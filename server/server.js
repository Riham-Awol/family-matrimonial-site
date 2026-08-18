/* =========================================================
   Family — Backend server
   Express REST API + WebSocket chat + photo uploads.
   ========================================================= */
const path = require("path");
const fs = require("fs");
const http = require("http");
const crypto = require("crypto");
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const multer = require("multer");
const { WebSocketServer } = require("ws");

// Load a .env file (if present) into process.env before anything reads config,
// so keys set in a .env file work without an extra dependency. Hosted env vars
// (Railway/Vercel dashboard) still take precedence — we never overwrite them.
(function loadDotEnv() {
  for (const p of [path.join(__dirname, "..", ".env"), path.join(__dirname, ".env")]) {
    try {
      if (!fs.existsSync(p)) continue;
      for (const raw of fs.readFileSync(p, "utf8").split("\n")) {
        const line = raw.trim();
        if (!line || line.startsWith("#")) continue;
        const eq = line.indexOf("=");
        if (eq < 0) continue;
        const key = line.slice(0, eq).trim();
        let val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
        if (key && process.env[key] === undefined) process.env[key] = val;
      }
    } catch (e) { /* ignore a malformed .env */ }
  }
})();

const db = require("./db");
const { rankMatches } = require("./match");
const ai = require("./ai");
const mail = require("./email");

const CODE_TTL_MS = 15 * 60 * 1000; // verification code lifetime: 15 minutes
// Generate a fresh verification code on a user and email it. Throws if the
// mail service isn't configured or the send fails.
async function issueEmailCode(user) {
  user.emailCode = mail.makeCode();
  user.emailCodeExpires = Date.now() + CODE_TTL_MS;
  db.persist();
  try {
    await mail.sendVerificationEmail(user.email, user.emailCode, user.name);
  } catch (e) {
    // Surface the real SMTP reason (e.g. unverified sender, bad login) in the
    // server logs so it can be diagnosed — the user still sees a generic message.
    console.error(`Verification email FAILED for ${user.email}: ${e.message}`);
    throw e;
  }
}

// Require email verification only when SMTP is configured AND it isn't turned
// off via REQUIRE_EMAIL_VERIFICATION=false. If email can't be sent, accounts
// are usable immediately — so sign-up is never blocked by email delivery.
const emailVerificationRequired = () =>
  process.env.REQUIRE_EMAIL_VERIFICATION !== "false" && mail.emailConfigured();

const PORT = process.env.PORT || 3000;
// On serverless (Vercel) each cold start would otherwise mint a new random
// secret and invalidate every token, so fall back to a stable default there.
const JWT_SECRET = process.env.JWT_SECRET || (process.env.VERCEL ? "foreverknot-shared-demo-secret" : crypto.randomBytes(32).toString("hex"));
const ROOT = path.join(__dirname, "..");
// Vercel's filesystem is read-only except /tmp; write uploads there.
const UPLOAD_DIR = process.env.VERCEL ? "/tmp/fk-uploads" : path.join(__dirname, "uploads");
try { if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true }); } catch (e) {}

const app = express();
app.disable("x-powered-by"); // don't advertise the framework
// Render/Vercel/most hosts sit behind a reverse proxy — trust X-Forwarded-For
// so req.ip is the real client IP (needed for correct per-user rate limiting).
app.set("trust proxy", true);

// Baseline security headers (clickjacking, MIME-sniffing, referrer, and a
// permissive-but-present CSP that still allows the app's inline styles, data:
// favicons and https images e.g. Cloudinary). HSTS is added by the host/CDN.
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Content-Security-Policy",
    "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' https: wss:; frame-ancestors 'self'");
  next();
});

app.use(express.json({ limit: "1mb" }));

// Lightweight in-memory rate limiter for auth endpoints (brute-force defense).
// Keyed on the real client IP (leftmost X-Forwarded-For, then req.ip) so users
// don't share a single proxy-IP bucket behind Render/Vercel.
const rlHits = new Map();
const clientIp = (req) => {
  const xff = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return xff || req.ip || "unknown";
};
const rlKey = (req) => clientIp(req) + ":" + req.path;
// Clear a client's bucket — called on a *successful* login so legitimate users
// are never locked out by earlier failed attempts.
function clearRateLimit(req) { rlHits.delete(rlKey(req)); }
function rateLimit({ windowMs = 15 * 60 * 1000, max = 30 } = {}) {
  return (req, res, next) => {
    const key = rlKey(req);
    const now = Date.now();
    const rec = rlHits.get(key);
    if (!rec || now > rec.reset) { rlHits.set(key, { count: 1, reset: now + windowMs }); return next(); }
    rec.count++;
    if (rec.count > max) {
      res.setHeader("Retry-After", Math.ceil((rec.reset - now) / 1000));
      return res.status(429).json({ error: "Too many attempts. Please wait a few minutes and try again." });
    }
    next();
  };
}
// Opportunistically evict expired buckets so the map can't grow unbounded.
setInterval(() => { const now = Date.now(); for (const [k, v] of rlHits) if (now > v.reset) rlHits.delete(k); }, 10 * 60 * 1000).unref?.();

// Load the DB blob into memory before each request and persist changes after.
// (Lets all routes stay synchronous while data lives in Redis on serverless.)
app.use(async (req, res, next) => {
  try { await db.ensureLoaded(); } catch (e) {}
  let flushed = false;
  const doFlush = () => { if (flushed) return; flushed = true; db.flush().catch(() => {}); };
  res.on("finish", doFlush);
  res.on("close", doFlush);
  next();
});

/* ---------- Helpers ---------- */
const FREE_INTEREST_LIMIT = 5;
const BOOST_HOURS = 24; // Spotlight duration
// Three membership tiers:
//   free — browse only (cannot express interest)
//   plus ($50/mo) — browse + express interest
//   pro  ($70/mo) — plus + Match of the Day, Who viewed me, Who likes you,
//                   Spotlight, and appointment priority/choice
const PLUS_PRICE = process.env.PLUS_PRICE || "50";
const PRO_PRICE = process.env.PRO_PRICE || "70";
const SUB_CURRENCY = process.env.SUB_CURRENCY || "USD";
const SUB_DAYS = 30;
const TIER_RANK = { free: 0, plus: 1, pro: 2 };
// Guided course: if a chosen couple hasn't met within 3 months, they can buy a
// matchmaker-hosted Zoom course — 2 classes/week for up to 2 months.
const COURSE_PRICE = process.env.COURSE_PRICE || "80";
const COURSE_GRACE_DAYS = 90;      // "can't meet in 3 months"
const COURSE_WEEKS = 8;            // max 2 months
const COURSE_PER_WEEK = 2;         // 2 classes per week
// A member's currently-active tier (expires with tierUntil). Legacy "premium"
// plan users are treated as pro.
function activeTier(u) {
  if (!u) return "free";
  if (u.tier && u.tierUntil && new Date(u.tierUntil).getTime() > Date.now()) return u.tier;
  if (u.plan === "premium") return "pro";
  return "free";
}
const canExpressInterest = (u) => TIER_RANK[activeTier(u)] >= TIER_RANK.plus;   // plus or pro
const isPro = (u) => activeTier(u) === "pro";
const isPremium = (u) => isPro(u);   // alias: pro-only features (spotlight, who-viewed/liked, verify)
// Is this member's Spotlight (profile boost) currently active?
const isBoosted = (u) => !!(u && u.boostedUntil && new Date(u.boostedUntil).getTime() > Date.now());

// Basic, public-safe profile (no private details or email).
const publicUser = (u) => u && ({
  id: u.id, name: u.name, gender: u.gender, age: u.age, birthPlace: u.birthPlace || "",
  religion: u.religion || "", role: u.role || (u.gender === "Female" ? "bride" : "groom"),
  profession: u.profession, city: u.city, country: u.country || "", community: u.community,
  about: u.about, color: u.color, verified: u.verified, plan: isPro(u) ? "premium" : "free", photo: u.photo,
  boosted: isBoosted(u), createdAt: u.createdAt,
});
// Full view for the signed-in owner (their own account).
const selfUser = (u) => u && ({ ...publicUser(u), email: u.email, details: u.details || {}, photos: u.photos || [], idVerified: !!u.verifiedAt, emailVerified: u.emailVerified !== false, boostedUntil: isBoosted(u) ? u.boostedUntil : null,
  tier: activeTier(u), tierUntil: activeTier(u) !== "free" ? u.tierUntil : null, canExpress: canExpressInterest(u), isPro: isPro(u) });
// Role helpers for the mediated matchmaker flow.
const roleOf = (u) => (u && u.role) || (u && u.gender === "Female" ? "bride" : "groom");
const isMatchmaker = (u) => roleOf(u) === "matchmaker";
const isAdmin = (u) => roleOf(u) === "admin";
const isStaff = (u) => isMatchmaker(u) || isAdmin(u);   // not a marriage-seeking member
const matchmakerFor = (religion) => db.data.users.find((u) => u.role === "matchmaker" && u.religion === religion);
// When a member submits a religion we don't cover yet, alert every admin so they
// can review it and (if appropriate) add a matchmaker for it. Fires once per new
// religion (skipped if another member already uses it).
function notifyNewReligion(religion, user) {
  const r = String(religion || "").trim();
  if (!r || db.RELIGIONS.includes(r)) return;
  const already = db.data.users.some((u) => u.id !== user.id && !isStaff(u) && (u.religion || "").toLowerCase() === r.toLowerCase());
  if (already) return;
  db.data.users.filter((u) => u.role === "admin").forEach((a) => notify(a.id, "newReligion", { fromId: user.id, religion: r }));
}
// The matchmaker responsible for a couple: an explicit admin assignment wins,
// otherwise the pre-made matchmaker for the couple's religion.
function matchmakerForChoice(c) {
  if (!c) return null;
  if (c.matchmakerId) { const m = userById(c.matchmakerId); if (m && m.role === "matchmaker") return m; }
  return matchmakerFor(c.religion);
}
// A matchmaker is "available" once they've turned availability on and set at
// least one weekday they hold sessions.
const isAvailable = (u) => !!(u && u.role === "matchmaker" && u.availability &&
  u.availability.available !== false && Array.isArray(u.availability.days) && u.availability.days.length > 0);
const apptForChoice = (c) => db.data.appointments.find((a) => a.choiceId === c.id) || null;
// The only messaging in the mediated flow is between a chosen couple and their
// assigned matchmaker (guided-course guidance). Allow a matchmaker ↔ a member
// of any couple currently assigned to them; block everything else.
function canCourseChat(a, b) {
  const pair = (mm, member) => mm && member && isMatchmaker(mm) && !isStaff(member) &&
    db.data.choices.some((c) => c.status !== "cancelled" && (c.groomId === member.id || c.brideId === member.id) &&
      matchmakerForChoice(c) && matchmakerForChoice(c).id === mm.id);
  return pair(a, b) || pair(b, a);
}
// Keep a photo-url list clean (max 5 gallery photos).
const sanitizePhotos = (arr) => (Array.isArray(arr) ? arr : []).filter((x) => typeof x === "string").slice(0, 5).map((x) => x.slice(0, 400));

// The interest record (if any) from `fromId` toward `toId`.
const interestBetween = (fromId, toId) => db.data.interests.find((i) => i.fromId === fromId && i.toId === toId);
// Record (or refresh) a profile visit — one row per visitor→owner pair.
function recordView(viewerId, ownerId) {
  const existing = db.data.profileViews.find((v) => v.viewerId === viewerId && v.ownerId === ownerId);
  if (existing) { existing.at = db.now(); existing.seenByOwner = false; }
  else db.data.profileViews.push({ id: db.uid(), viewerId, ownerId, at: db.now(), seenByOwner: false });
  db.save();
}
// An ACCEPTED interest between two members (either direction) = a real match.
function acceptedBetween(a, b) {
  const x = interestBetween(a, b), y = interestBetween(b, a);
  return (!!x && x.status === "accepted") || (!!y && y.status === "accepted");
}
// A viewer may see a target's detailed profile when:
//  - it's their own profile;
//  - an interest between them was ACCEPTED (either direction — a match); or
//  - the target SENT the viewer a request that is still pending. This lets the
//    recipient (e.g. a bride) review the requester's (groom's) full details
//    before deciding to accept.
function canSeeDetails(viewerId, targetId) {
  if (!viewerId) return false;
  if (viewerId === targetId) return true;
  if (acceptedBetween(viewerId, targetId)) return true;
  const incoming = interestBetween(targetId, viewerId); // target → viewer
  return !!incoming && incoming.status === "pending";
}
// True when the signed-in member and another are a confirmed match (accepted).
// Drives the matched badge, top-of-list ordering, and "choose".
function isMatchedWith(meId, otherId) {
  return meId !== otherId && acceptedBetween(meId, otherId);
}
// A member's active (exclusive) choice, if any. While it exists nobody else may
// request, accept or choose them — they are committed to one person.
function activeChoiceOf(userId) {
  return db.data.choices.find((c) => (c.groomId === userId || c.brideId === userId) && (c.status === "pending" || c.status === "scheduled"));
}
const otherInChoice = (choice, meId) => (choice.groomId === meId ? choice.brideId : choice.groomId);
// Family-connection status between the signed-in user and another.
function linkStatus(meId, otherId) {
  const l = db.data.familyLinks.find((x) => (x.fromId === meId && x.toId === otherId) || (x.fromId === otherId && x.toId === meId));
  if (!l) return "none";
  if (l.status === "connected") return "connected";
  return l.fromId === meId ? "pending_out" : "pending_in";
}
// Create a notification for a user.
function notify(userId, type, meta = {}) {
  db.data.notifications.push({ id: db.uid(), userId, type, fromId: meta.fromId || null, read: false, createdAt: db.now(), meta });
  db.save();
  deliver(userId, { type: "notification" });
}
// Keep only plain string/number/array-of-string values (defence in depth).
function sanitizeDetails(input) {
  const out = {};
  if (!input || typeof input !== "object") return out;
  Object.keys(input).slice(0, 80).forEach((k) => {
    const v = input[k];
    if (typeof v === "string") out[k] = v.slice(0, 500);
    else if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
    else if (Array.isArray(v)) out[k] = v.slice(0, 20).map((x) => String(x).slice(0, 80));
  });
  return out;
}
function sign(user) { return jwt.sign({ id: user.id }, JWT_SECRET, { expiresIn: "7d" }); }
function userById(id) { return db.data.users.find((u) => u.id === id); }

// Attaches req.user when a valid token is present (optional auth).
function auth(required) {
  return (req, res, next) => {
    const h = req.headers.authorization || "";
    const token = h.startsWith("Bearer ") ? h.slice(7) : null;
    if (token) {
      try {
        const payload = jwt.verify(token, JWT_SECRET);
        req.user = userById(payload.id) || null;
      } catch (e) { req.user = null; }
    }
    if (required && !req.user) return res.status(401).json({ error: "Please sign in to continue." });
    next();
  };
}

/* ---------- Uploads ----------
   Files are received in memory, then either stored on Cloudinary (durable,
   free tier — set CLOUDINARY_URL) or written to local disk as a fallback.
   Cloudinary is recommended on ephemeral hosts (Render/Vercel free) where the
   local disk is wiped on restart. */
const cloudinary = require("./cloudinary");
if (cloudinary.enabled) console.log("Uploads: Cloudinary (" + cloudinary.cloudName + ")");
else console.log("Uploads: local disk (" + UPLOAD_DIR + ") — set CLOUDINARY_URL for durable storage");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 }, // 4 MB
  fileFilter: (req, file, cb) => {
    if (/^image\/(jpe?g|png|webp|gif)$/.test(file.mimetype)) cb(null, true);
    else cb(new Error("Only image files (jpg, png, webp, gif) are allowed."));
  },
});
const extFor = (file) => (path.extname(file.originalname) || ".jpg").toLowerCase().slice(0, 5);

app.post("/api/upload", auth(false), (req, res) => {
  upload.single("photo")(req, res, async (err) => {
    if (err) return res.status(400).json({ error: err.message });
    if (!req.file) return res.status(400).json({ error: "No file received." });
    const saveToDisk = () => {
      const name = Date.now().toString(36) + "-" + crypto.randomBytes(4).toString("hex") + extFor(req.file);
      fs.writeFileSync(path.join(UPLOAD_DIR, name), req.file.buffer);
      return "/uploads/" + name;
    };
    try {
      if (cloudinary.enabled) {
        try {
          const url = await cloudinary.uploadBuffer(req.file.buffer, req.file.originalname);
          return res.json({ url });
        } catch (e) {
          // Don't fail the sign-up over a photo — fall back to local disk.
          console.error("Cloudinary upload failed, falling back to disk:", e.message);
        }
      }
      res.json({ url: saveToDisk() });
    } catch (e) {
      console.error("Upload failed:", e.message);
      res.status(500).json({ error: "Could not save the image. Please try again." });
    }
  });
});

/* ---------- Health (Railway/Render/monitoring) ---------- */
app.get("/api/health", async (req, res) => {
  const p = await db.ping();
  res.json({ ok: true, store: p.store, dbConnected: p.connected, users: db.data.users.length, time: db.now() });
});

/* ---------- Auth ---------- */
app.post("/api/auth/register", rateLimit({ max: 20 }), async (req, res) => {
  const b = req.body || {};
  const email = String(b.email || "").trim().toLowerCase();
  const name = String(b.name || "").trim();
  const password = String(b.password || "");
  if (!name || !email || !password) return res.status(400).json({ error: "Name, email and password are required." });
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ error: "Please enter a valid email address." });
  if (password.length < 6) return res.status(400).json({ error: "Password must be at least 6 characters." });
  if (!b.gender || !b.age || !b.profession || !b.city)
    return res.status(400).json({ error: "Please complete gender, age, profession and city." });
  const religion = String(b.religion || "").trim();
  if (!religion) return res.status(400).json({ error: "Please choose your religion." });
  if (religion.length > 40) return res.status(400).json({ error: "Religion name is too long." });
  const existing = db.data.users.find((u) => u.email === email);
  // Only a *verified* account blocks re-use. An unverified one (e.g. a previous
  // attempt that never confirmed) is refreshed and re-sent a code — so someone
  // signing up again with the same email isn't told it "already exists".
  if (existing && existing.emailVerified !== false)
    return res.status(409).json({ error: "An account with this email already exists. Please sign in instead." });

  const fields = {
    name, passwordHash: bcrypt.hashSync(password, 10),
    gender: b.gender, age: +b.age, birthPlace: String(b.birthPlace || "").trim(),
    religion, role: b.gender === "Female" ? "bride" : "groom",
    profession: String(b.profession).trim(),
    city: String(b.city).trim(), country: String(b.country || "").trim(), community: String(b.community || "").trim(),
    about: String(b.about || "").trim(), color: Number.isFinite(+b.color) ? +b.color : 0,
    photo: b.photo || null, photos: sanitizePhotos(b.photos), details: sanitizeDetails(b.details),
  };
  const needVerify = emailVerificationRequired();
  let user;
  if (existing) {
    Object.assign(existing, fields);   // refresh the pending (unverified) account
    user = existing;
  } else {
    user = { id: db.uid(), email, plan: "free", verified: false, emailVerified: needVerify ? false : true, createdAt: db.now(), ...fields };
    db.data.users.push(user);
    notifyNewReligion(religion, user);   // alert admins if this religion isn't one we cover yet
  }
  if (!needVerify) user.emailVerified = true;
  db.persist();

  // Verification off (or email not available) → the account is ready; log in now.
  if (!needVerify) return res.status(existing ? 200 : 201).json({ token: sign(user), user: selfUser(user) });

  // Otherwise email a verification code; the account stays unverified until confirmed.
  try {
    await issueEmailCode(user);
  } catch (e) {
    return res.status(201).json({ requiresVerification: true, email, emailSent: false,
      error: "Account created, but we couldn't send the verification email. Please use Resend, or contact support." });
  }
  res.status(existing ? 200 : 201).json({ requiresVerification: true, email, emailSent: true });
});

app.post("/api/auth/login", rateLimit({ max: 30 }), async (req, res) => {
  const b = req.body || {};
  const email = String(b.email || "").trim().toLowerCase();
  const user = db.data.users.find((u) => u.email === email);
  if (!user || !bcrypt.compareSync(String(b.password || ""), user.passwordHash))
    return res.status(401).json({ error: "Invalid email or password." });
  clearRateLimit(req); // correct credentials → reset this IP's failed-attempt count
  // Accounts created before verification existed (and demo/seed users) have no
  // emailVerified flag and are treated as verified. Only explicitly-false blocks,
  // and only while email verification is actually required.
  if (emailVerificationRequired() && user.emailVerified === false) {
    let emailSent = true;
    try { await issueEmailCode(user); } catch (e) { emailSent = false; }
    return res.json({ requiresVerification: true, email, emailSent });
  }
  res.json({ token: sign(user), user: selfUser(user) });
});

// Confirm a verification code → marks the email verified and logs the user in.
app.post("/api/auth/verify-email", (req, res) => {
  const b = req.body || {};
  const email = String(b.email || "").trim().toLowerCase();
  const code = String(b.code || "").trim();
  const user = db.data.users.find((u) => u.email === email);
  if (!user) return res.status(404).json({ error: "No account found for that email." });
  if (user.emailVerified !== false) return res.json({ token: sign(user), user: selfUser(user) }); // already verified
  if (!user.emailCode || !user.emailCodeExpires) return res.status(400).json({ error: "No code pending. Please request a new one." });
  if (Date.now() > user.emailCodeExpires) return res.status(400).json({ error: "That code has expired. Please request a new one." });
  if (code !== user.emailCode) return res.status(400).json({ error: "That code is incorrect. Please check and try again." });
  user.emailVerified = true;
  delete user.emailCode; delete user.emailCodeExpires;
  db.persist();
  res.json({ token: sign(user), user: selfUser(user) });
});

// Resend a fresh verification code.
app.post("/api/auth/resend-code", rateLimit({ max: 6 }), async (req, res) => {
  const b = req.body || {};
  const email = String(b.email || "").trim().toLowerCase();
  const user = db.data.users.find((u) => u.email === email);
  if (!user) return res.status(404).json({ error: "No account found for that email." });
  if (user.emailVerified !== false) return res.json({ ok: true, alreadyVerified: true });
  try { await issueEmailCode(user); res.json({ ok: true }); }
  catch (e) { res.status(502).json({ error: "Could not send the email right now. Please try again shortly." }); }
});

app.get("/api/auth/me", auth(true), (req, res) => res.json({ user: selfUser(req.user) }));

app.patch("/api/auth/me", auth(true), (req, res) => {
  const b = req.body || {};
  const u = req.user;
  ["name", "profession", "city", "country", "community", "about", "photo"].forEach((k) => {
    if (b[k] !== undefined) u[k] = typeof b[k] === "string" ? b[k].trim() : b[k];
  });
  if (b.age !== undefined) u.age = +b.age;
  if (b.gender !== undefined) u.gender = b.gender;
  if (b.color !== undefined) u.color = +b.color;
  if (b.details !== undefined) u.details = { ...(u.details || {}), ...sanitizeDetails(b.details) };
  if (b.photos !== undefined) u.photos = sanitizePhotos(b.photos);
  db.persist();
  res.json({ user: selfUser(u) });
});

/* ---------- Verification (upload ID — premium feature) ---------- */
app.post("/api/verify", auth(true), (req, res) => {
  if (!isPremium(req.user))
    return res.status(402).json({ error: "Profile verification is a Premium feature. Upgrade to verify your profile.", upgrade: true });
  const idPhoto = (req.body || {}).idPhoto;
  if (!idPhoto || typeof idPhoto !== "string") return res.status(400).json({ error: "Please upload a photo of your ID." });
  // The ID image is stored privately and never returned in any profile response.
  req.user.idPhoto = idPhoto.slice(0, 400);
  req.user.verified = true;
  req.user.verifiedAt = db.now();
  db.persist();
  res.json({ user: selfUser(req.user) });
});

/* ---------- Premium membership + PayPal ---------- */
// Accept common env-var aliases so a small naming mismatch doesn't silently
// disable payments (the #1 "PayPal isn't redirecting" cause).
const PAYPAL_ID = (process.env.PAYPAL_CLIENT_ID || process.env.PAYPAL_ID || process.env.PAYPAL_CLIENTID || "").trim();
const PAYPAL_SECRET = (process.env.PAYPAL_SECRET || process.env.PAYPAL_CLIENT_SECRET || process.env.PAYPAL_SECRET_KEY || "").trim();
const PAYPAL_API = /^live$/i.test(process.env.PAYPAL_ENV || "") ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
const PREMIUM_PRICE = process.env.PREMIUM_PRICE || "4.99";
const PREMIUM_CURRENCY = process.env.PREMIUM_CURRENCY || "USD";
const paypalConfigured = () => !!(PAYPAL_ID && PAYPAL_SECRET);

async function paypalTokenFor(apiBase) {
  const r = await fetch(apiBase + "/v1/oauth2/token", {
    method: "POST",
    headers: { Authorization: "Basic " + Buffer.from(PAYPAL_ID + ":" + PAYPAL_SECRET).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  });
  if (!r.ok) throw new Error("PayPal authentication failed (HTTP " + r.status + ")");
  return (await r.json()).access_token;
}
async function paypalToken() { return paypalTokenFor(PAYPAL_API); }

// Frontend reads this to decide whether to render PayPal buttons.
app.get("/api/billing/config", (req, res) => res.json({ paypalClientId: PAYPAL_ID, configured: paypalConfigured(), price: PREMIUM_PRICE, currency: SUB_CURRENCY, plusPrice: PLUS_PRICE, proPrice: PRO_PRICE, coursePrice: COURSE_PRICE }));

// Admin diagnostic: is PayPal actually usable? Reports whether the keys were
// found, in which env, and whether they authenticate — without leaking secrets.
app.get("/api/billing/paypal-status", auth(true), async (req, res) => {
  if (!isAdmin(req.user)) return res.status(403).json({ error: "Admins only." });
  const env = /^live$/i.test(process.env.PAYPAL_ENV || "") ? "live" : "sandbox";
  const clientIdSource = process.env.PAYPAL_CLIENT_ID ? "PAYPAL_CLIENT_ID" : process.env.PAYPAL_ID ? "PAYPAL_ID" : process.env.PAYPAL_CLIENTID ? "PAYPAL_CLIENTID" : null;
  const secretSource = process.env.PAYPAL_SECRET ? "PAYPAL_SECRET" : process.env.PAYPAL_CLIENT_SECRET ? "PAYPAL_CLIENT_SECRET" : process.env.PAYPAL_SECRET_KEY ? "PAYPAL_SECRET_KEY" : null;
  const base = { configured: paypalConfigured(), env, clientIdFound: !!PAYPAL_ID, secretFound: !!PAYPAL_SECRET, clientIdSource, secretSource };
  if (!paypalConfigured()) {
    return res.json({ ...base, auth: "skipped", hint: "Keys not detected by the server. Set PAYPAL_CLIENT_ID and PAYPAL_SECRET on the host and redeploy." });
  }
  try {
    await paypalToken();
    res.json({ ...base, auth: "ok", hint: "PayPal is working. Payments will redirect to " + env + " PayPal." });
  } catch (e) {
    // Auth failed on the configured env — test the OTHER env to detect a
    // sandbox/live mismatch (the most common cause).
    const otherEnv = env === "live" ? "sandbox" : "live";
    const otherBase = env === "live" ? "https://api-m.sandbox.paypal.com" : "https://api-m.paypal.com";
    let otherOk = false;
    try { await paypalTokenFor(otherBase); otherOk = true; } catch (_) {}
    const hint = otherOk
      ? "These are actually " + otherEnv.toUpperCase() + " keys. Set PAYPAL_ENV=" + otherEnv + " (or replace them with your " + env + " app's Client ID and Secret), then redeploy."
      : "Both environments rejected these keys — the Client ID or Secret is wrong or has a typo. Copy them again from your PayPal " + env + " app (make sure the dashboard toggle is on " + env + ").";
    res.json({ ...base, auth: "failed", mismatch: otherOk, worksIn: otherOk ? otherEnv : null, error: e.message, hint });
  }
});

// Verify a completed PayPal order server-side, then grant Premium.
app.post("/api/billing/paypal/capture", auth(true), async (req, res) => {
  if (!paypalConfigured()) return res.status(400).json({ error: "PayPal is not configured on the server." });
  const orderID = (req.body || {}).orderID;
  if (!orderID) return res.status(400).json({ error: "Missing order id." });
  try {
    const token = await paypalToken();
    const r = await fetch(PAYPAL_API + "/v2/checkout/orders/" + encodeURIComponent(orderID), { headers: { Authorization: "Bearer " + token } });
    const order = await r.json();
    if (!r.ok || order.status !== "COMPLETED") return res.status(402).json({ error: "Payment is not completed." });
    req.user.plan = "premium";
    req.user.premiumSince = req.user.premiumSince || db.now();
    req.user.lastPaymentId = orderID;
    db.persist();
    res.json({ user: selfUser(req.user) });
  } catch (e) { res.status(502).json({ error: "Could not verify payment: " + e.message }); }
});

/* ---------- Unified PayPal checkout for tiers + course ----------
   Amounts are fixed on the server (never trusted from the client), the order
   is created and captured server-side, the captured amount is re-checked, and
   only then is the membership/course granted. Works for item ∈ plus|pro|course. */
function payItemInfo(item) {
  if (item === "plus") return { amount: PLUS_PRICE, desc: "Family Plus membership (1 month)" };
  if (item === "pro") return { amount: PRO_PRICE, desc: "Family Pro membership (1 month)" };
  if (item === "course") return { amount: COURSE_PRICE, desc: "Family guided Zoom course" };
  return null;
}
// Step 1: create a PayPal order for the chosen item and hand its id to the client.
app.post("/api/pay/create-order", auth(true), async (req, res) => {
  if (!paypalConfigured()) return res.status(400).json({ error: "PayPal is not configured on the server." });
  const item = String((req.body || {}).item || "");
  const info = payItemInfo(item);
  if (!info) return res.status(400).json({ error: "Unknown item." });
  // Never start a charge we couldn't fulfil (e.g. course not yet unlocked).
  if (item === "course") { const g = courseEligibility(req.user); if (!g.ok) return res.status(g.code).json({ error: g.error }); }
  // Where PayPal sends the buyer back after they approve/cancel (redirect flow).
  const proto = (req.headers["x-forwarded-proto"] || req.protocol || "https").split(",")[0].trim();
  const host = req.headers["x-forwarded-host"] || req.get("host");
  const base = proto + "://" + host;
  try {
    const token = await paypalToken();
    const r = await fetch(PAYPAL_API + "/v2/checkout/orders", {
      method: "POST",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({
        intent: "CAPTURE",
        purchase_units: [{
          amount: { currency_code: SUB_CURRENCY, value: String(info.amount) },
          description: info.desc, custom_id: item + ":" + req.user.id,
        }],
        application_context: {
          brand_name: "Family",
          user_action: "PAY_NOW",
          shipping_preference: "NO_SHIPPING",
          return_url: base + "/?ppreturn=1&item=" + encodeURIComponent(item),
          cancel_url: base + "/?ppcancel=1",
        },
      }),
    });
    const order = await r.json();
    if (!r.ok || !order.id) return res.status(502).json({ error: "Could not start PayPal checkout." });
    const approve = (order.links || []).find((l) => l.rel === "approve" || l.rel === "payer-action");
    res.json({ orderID: order.id, approveUrl: approve ? approve.href : null });
  } catch (e) { res.status(502).json({ error: "Payment error: " + e.message }); }
});
// Step 2: capture the approved order, verify it, then grant the item.
app.post("/api/pay/capture", auth(true), async (req, res) => {
  if (!paypalConfigured()) return res.status(400).json({ error: "PayPal is not configured on the server." });
  const { orderID, item } = req.body || {};
  const info = payItemInfo(item);
  if (!orderID || !info) return res.status(400).json({ error: "Missing order id or item." });
  try {
    const token = await paypalToken();
    const r = await fetch(PAYPAL_API + "/v2/checkout/orders/" + encodeURIComponent(orderID) + "/capture", {
      method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    });
    const order = await r.json();
    if (!r.ok || order.status !== "COMPLETED") return res.status(402).json({ error: "Payment was not completed." });
    // Re-verify the money actually captured matches the server-side price.
    const cap = order.purchase_units && order.purchase_units[0] &&
      order.purchase_units[0].payments && order.purchase_units[0].payments.captures &&
      order.purchase_units[0].payments.captures[0];
    if (!cap || cap.status !== "COMPLETED" || Number(cap.amount && cap.amount.value) !== Number(info.amount))
      return res.status(402).json({ error: "Payment amount could not be verified." });
    if (item === "plus" || item === "pro") {
      grantTier(req.user, item, orderID);
      return res.json({ user: selfUser(req.user), tier: item, tierUntil: req.user.tierUntil });
    }
    const out = grantCourse(req.user, orderID);
    if (out.error) return res.status(out.code).json({ error: out.error });
    res.json({ course: courseView(out.course) });
  } catch (e) { res.status(502).json({ error: "Could not verify payment: " + e.message }); }
});

// Demo upgrade — only usable when PayPal is NOT configured (local/demo).
app.post("/api/billing/upgrade", auth(true), (req, res) => {
  if (paypalConfigured()) return res.status(403).json({ error: "Please pay with PayPal to upgrade." });
  req.user.plan = "premium";
  req.user.premiumSince = req.user.premiumSince || db.now();
  db.persist();
  res.json({ user: selfUser(req.user) });
});
app.post("/api/billing/cancel", auth(true), (req, res) => {
  req.user.plan = "free"; delete req.user.premiumSince;
  db.persist();
  res.json({ user: selfUser(req.user) });
});

/* ---------- Membership tiers (free / plus $50 / pro $70) ---------- */
app.get("/api/subscription", auth(true), (req, res) => {
  res.json({ currency: SUB_CURRENCY, days: SUB_DAYS,
    tier: activeTier(req.user), tierUntil: activeTier(req.user) !== "free" ? req.user.tierUntil : null,
    tiers: [
      { id: "free", price: "0", name: "Free", perks: ["Browse profiles"] },
      { id: "plus", price: PLUS_PRICE, name: "Plus", perks: ["Browse profiles", "Express interest / send requests"] },
      { id: "pro", price: PRO_PRICE, name: "Pro", perks: ["Everything in Plus", "Match of the Day", "Who viewed me", "Who likes you", "Spotlight boost", "Priority appointment scheduling"] },
    ] });
});
// Activate (or extend) a paid tier for one billing period. Shared by the demo
// path and the verified-PayPal path so both grant membership identically.
function grantTier(user, tier, paymentId) {
  // Extend only when re-buying the same tier; switching tiers starts fresh.
  const base = (activeTier(user) === tier) ? new Date(user.tierUntil).getTime() : Date.now();
  user.tier = tier;
  user.tierUntil = new Date(base + SUB_DAYS * 24 * 3600 * 1000).toISOString();
  user.tierSince = user.tierSince || db.now();
  if (paymentId) user.lastPaymentId = paymentId;
  delete user.plan; delete user.premiumSince; // superseded by tiers
  db.persist();
}
// Subscribe to (or extend) a tier for one billing period. When PayPal is
// configured the client must pay first (via /api/pay/*); this demo path only
// works on servers without PayPal keys (local/testing).
app.post("/api/subscription/subscribe", auth(true), (req, res) => {
  const tier = String((req.body || {}).tier || "plus");
  if (!(tier === "plus" || tier === "pro")) return res.status(400).json({ error: "Choose the Plus or Pro plan." });
  if (paypalConfigured()) return res.status(403).json({ error: "Please complete payment with PayPal to activate this plan.", pay: true });
  grantTier(req.user, tier);
  res.json({ user: selfUser(req.user), tier, tierUntil: req.user.tierUntil });
});
app.post("/api/subscription/cancel", auth(true), (req, res) => {
  delete req.user.tier; delete req.user.tierUntil; delete req.user.tierSince; delete req.user.plan;
  db.persist();
  res.json({ user: selfUser(req.user) });
});

/* ---------- Premium feature: Spotlight (profile boost) ---------- */
// Activate a 24-hour Spotlight so this profile floats to the top of matches
// and search. Premium only.
app.post("/api/boost", auth(true), (req, res) => {
  if (!isPremium(req.user))
    return res.status(402).json({ error: "Spotlight is a Premium feature. Upgrade to boost your profile.", upgrade: true });
  const until = new Date(Date.now() + BOOST_HOURS * 3600 * 1000).toISOString();
  req.user.boostedUntil = until;
  db.persist();
  res.json({ user: selfUser(req.user), boostedUntil: until, hours: BOOST_HOURS });
});

/* ---------- Premium feature: Who viewed your profile ---------- */
// Free members see only the count (blurred); Premium sees the full visitor
// list with names, photos and when they visited.
app.get("/api/profile-visitors", auth(true), (req, res) => {
  const meId = req.user.id;
  const views = db.data.profileViews
    .filter((v) => v.ownerId === meId && v.viewerId !== meId)
    .sort((a, b) => (a.at < b.at ? 1 : -1));
  const total = views.length;
  const newCount = views.filter((v) => !v.seenByOwner).length;

  if (!isPremium(req.user)) {
    // Blurred preview: colours/initials only, no identities.
    const preview = views.slice(0, 6).map((v) => {
      const u = userById(v.viewerId);
      return { color: u ? u.color : 0 };
    });
    return res.json({ locked: true, count: total, newCount, preview });
  }

  const visitors = views.map((v) => {
    const u = userById(v.viewerId);
    return u ? { at: v.at, isNew: !v.seenByOwner, ...publicUser(u) } : null;
  }).filter(Boolean);
  // Mark them as seen now that the owner (Premium) has looked.
  let changed = false;
  views.forEach((v) => { if (!v.seenByOwner) { v.seenByOwner = true; changed = true; } });
  if (changed) db.save();
  res.json({ locked: false, count: total, newCount, visitors });
});

// Aggregate member locations for the world globe (public).
app.get("/api/stats/locations", (req, res) => {
  const byCountry = {};
  db.data.users.forEach((u) => {
    const c = (u.country || "").trim(); if (!c) return;
    if (!byCountry[c]) byCountry[c] = { country: c, count: 0, cities: new Set() };
    byCountry[c].count++; if (u.city) byCountry[c].cities.add(u.city.trim());
  });
  res.json({
    locations: Object.values(byCountry).map((x) => ({ country: x.country, count: x.count, cities: [...x.cities] })),
    totalMembers: db.data.users.length,
    countries: Object.keys(byCountry).length,
  });
});

// Permanently delete the signed-in user's account and all their data.
app.delete("/api/auth/me", auth(true), (req, res) => {
  const id = req.user.id;
  const d = db.data;
  d.users = d.users.filter((u) => u.id !== id);
  d.familyMembers = d.familyMembers.filter((m) => m.userId !== id);
  d.connections = d.connections.filter((c) => c.userId !== id);
  d.familyLinks = d.familyLinks.filter((x) => x.fromId !== id && x.toId !== id);
  d.preferences = d.preferences.filter((p) => p.userId !== id);
  d.shortlists = d.shortlists.filter((s) => s.userId !== id && s.targetId !== id);
  d.interests = d.interests.filter((i) => i.fromId !== id && i.toId !== id);
  d.notifications = d.notifications.filter((n) => n.userId !== id && n.fromId !== id);
  d.messages = d.messages.filter((m) => m.fromId !== id && m.toId !== id);
  db.persist();
  res.json({ ok: true });
});

/* ---------- Profiles / search ---------- */
app.get("/api/profiles", auth(false), (req, res) => {
  const q = String(req.query.q || "").trim().toLowerCase();
  const { gender, profession, city, country, community, ageMin, ageMax, verified, sort } = req.query;

  // Matchmakers are never browsable.
  let list = db.data.users.filter((u) => u.role !== "matchmaker" && u.role !== "admin").map(publicUser);
  // exclude self from the browse grid
  if (req.user) list = list.filter((p) => p.id !== req.user.id);
  // Mediated flow: grooms and brides both browse the opposite gender of the
  // same religion. Matchmakers don't browse.
  if (req.user) {
    if (isStaff(req.user)) {
      list = [];
    } else {
      const opp = req.user.gender === "Female" ? "Male" : "Female";
      list = list.filter((p) => p.gender === opp && (!req.user.religion || p.religion === req.user.religion));
    }
  }
  // Mediated exclusivity: members already committed to someone (chosen —
  // pending or scheduled) are off the market, so hide them from browsing.
  const committed = new Set();
  db.data.choices.forEach((c) => {
    if (c.status === "pending" || c.status === "scheduled") { committed.add(c.groomId); committed.add(c.brideId); }
  });
  list = list.filter((p) => !committed.has(p.id));

  list = list.filter((p) => {
    if (q && ![p.name, p.city, p.country, p.profession, p.community, p.about].join(" ").toLowerCase().includes(q)) return false;
    if (gender && p.gender !== gender) return false;
    if (profession && p.profession !== profession) return false;
    if (country && p.country !== country) return false;
    if (city && p.city !== city) return false;
    if (community && !String(p.community || "").toLowerCase().includes(String(community).toLowerCase())) return false;
    if (ageMin && p.age < +ageMin) return false;
    if (ageMax && p.age > +ageMax) return false;
    if (verified === "true" && !p.verified) return false;
    return true;
  });

  switch (sort) {
    case "age-asc": list.sort((a, b) => a.age - b.age); break;
    case "age-desc": list.sort((a, b) => b.age - a.age); break;
    case "name": list.sort((a, b) => a.name.localeCompare(b.name)); break;
    default: list.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }
  // Spotlight (Premium boost): boosted profiles float to the top, otherwise
  // keeping the chosen sort order between themselves.
  list.sort((a, b) => (b.boosted ? 1 : 0) - (a.boosted ? 1 : 0));

  // annotate shortlist + matched state for the signed-in user
  if (req.user) {
    const mine = new Set(db.data.shortlists.filter((s) => s.userId === req.user.id).map((s) => s.targetId));
    list = list.map((p) => ({ ...p, shortlisted: mine.has(p.id), matched: isMatchedWith(req.user.id, p.id) }));
  }

  res.json({
    profiles: list,
    facets: (() => {
      // Build filter options from browsable members only (not staff), dropping blanks.
      const members = db.data.users.filter((u) => u.role !== "matchmaker" && u.role !== "admin");
      const uniq = (key) => [...new Set(members.map((u) => u[key]).filter(Boolean))].sort();
      return { professions: uniq("profession"), countries: uniq("country"), cities: uniq("city"), communities: uniq("community") };
    })(),
  });
});

app.get("/api/profiles/:id", auth(false), (req, res) => {
  const u = userById(req.params.id);
  if (!u) return res.status(404).json({ error: "Profile not found." });
  const out = publicUser(u);
  const meId = req.user && req.user.id;
  const unlocked = canSeeDetails(meId, u.id);
  out.canSeeDetails = unlocked;
  if (unlocked) {
    out.details = u.details || {};
    out.photos = u.photos || [];   // gallery visible only once the profile is unlocked
    out.family = db.data.familyMembers.filter((m) => m.userId === u.id);
  }
  if (req.user) {
    out.isSelf = meId === u.id;
    out.shortlisted = db.data.shortlists.some((s) => s.userId === meId && s.targetId === u.id);
    const mine = interestBetween(meId, u.id);           // interest I sent to them
    out.interestStatus = mine ? mine.status : "none";   // none | pending | accepted | declined
    const theirs = interestBetween(u.id, meId);         // interest they sent to me
    out.theyInterested = theirs ? theirs.status : "none";
    out.linkStatus = linkStatus(meId, u.id);
    // Record a profile visit (one row per visitor→owner; refresh its time).
    if (meId !== u.id) recordView(meId, u.id);
  }
  res.json({ profile: out });
});

/* ---------- My Match (compatibility) ---------- */
app.get("/api/preferences", auth(true), (req, res) => {
  const prefs = db.data.preferences.find((p) => p.userId === req.user.id) || null;
  res.json({ preferences: prefs });
});

app.put("/api/preferences", auth(true), (req, res) => {
  const b = req.body || {};
  const toList = (v) => Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean)
    : String(v || "").split(",").map((x) => x.trim()).filter(Boolean);
  let prefs = db.data.preferences.find((p) => p.userId === req.user.id);
  const next = {
    userId: req.user.id,
    ageMin: b.ageMin ? +b.ageMin : null,
    ageMax: b.ageMax ? +b.ageMax : null,
    gender: b.gender || null,
    cities: toList(b.cities),
    communities: toList(b.communities),
    professions: toList(b.professions),
    updatedAt: db.now(),
  };
  if (prefs) Object.assign(prefs, next);
  else db.data.preferences.push(next);
  db.persist();
  res.json({ preferences: next });
});

app.get("/api/matches", auth(true), (req, res) => {
  const me = req.user;
  if (isMatchmaker(me)) return res.json({ matches: [], preferences: null }); // matchmakers don't browse
  const prefs = db.data.preferences.find((p) => p.userId === me.id) || {};
  // A bride is matched with grooms and a groom with brides — same religion only,
  // and matchmakers are never candidates.
  const opposite = me.gender === "Female" ? "Male" : me.gender === "Male" ? "Female" : null;
  let candidates = db.data.users.filter((u) => u.role !== "matchmaker" && u.role !== "admin").map(publicUser).filter((c) => c.id !== me.id);
  if (opposite) candidates = candidates.filter((c) => c.gender === opposite);
  if (me.religion) candidates = candidates.filter((c) => c.religion === me.religion); // strict same-religion
  let ranked = rankMatches(me, prefs, candidates);
  // Tag mutually-accepted matches (an accepted love interest either way).
  ranked = ranked.map((p) => ({ ...p, matched: isMatchedWith(me.id, p.id) }));
  // Ordering priority: accepted matches first, then Spotlight-boosted profiles,
  // otherwise keep the compatibility ranking.
  ranked.sort((a, b) =>
    (b.matched ? 1 : 0) - (a.matched ? 1 : 0) ||
    (b.boosted ? 1 : 0) - (a.boosted ? 1 : 0));
  const mine = new Set(db.data.shortlists.filter((s) => s.userId === me.id).map((s) => s.targetId));
  ranked = ranked.map((p) => ({ ...p, shortlisted: mine.has(p.id) }));
  res.json({ matches: ranked, preferences: prefs.userId ? prefs : null });
});

// Match of the Day — one hand-picked compatible profile that stays the same
// all day for a member and refreshes at midnight. Picked deterministically
// from their top matches by a date-seeded index, so it's stable yet rotates.
app.get("/api/match-of-the-day", auth(true), (req, res) => {
  const me = req.user;
  const now0 = new Date();
  const reset0 = new Date(Date.UTC(now0.getUTCFullYear(), now0.getUTCMonth(), now0.getUTCDate() + 1));
  if (isMatchmaker(me)) return res.json({ match: null, resetAt: reset0.toISOString() });
  if (!isPro(me)) return res.json({ match: null, locked: true, resetAt: reset0.toISOString() }); // Pro-only
  const prefs = db.data.preferences.find((p) => p.userId === me.id) || {};
  const opposite = me.gender === "Female" ? "Male" : me.gender === "Male" ? "Female" : null;
  let candidates = db.data.users.filter((u) => u.role !== "matchmaker" && u.role !== "admin").map(publicUser).filter((c) => c.id !== me.id);
  if (opposite) candidates = candidates.filter((c) => c.gender === opposite);
  if (me.religion) candidates = candidates.filter((c) => c.religion === me.religion);
  // Focus on fresh discovery: drop people already mutually matched.
  candidates = candidates.filter((c) => !isMatchedWith(me.id, c.id));
  let ranked = rankMatches(me, prefs, candidates);
  const now = new Date();
  const dayKey = now.toISOString().slice(0, 10);                 // YYYY-MM-DD (UTC)
  const nextReset = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)); // next UTC midnight
  if (!ranked.length) return res.json({ match: null, resetAt: nextReset.toISOString() });
  // Seed a stable index from the date + member id, chosen among the top picks.
  let seed = 0; const s = dayKey + "|" + me.id;
  for (let i = 0; i < s.length; i++) seed = (seed * 31 + s.charCodeAt(i)) >>> 0;
  const pool = ranked.slice(0, Math.min(8, ranked.length));
  const pick = pool[seed % pool.length];
  const shortlisted = db.data.shortlists.some((x) => x.userId === me.id && x.targetId === pick.id);
  res.json({ match: { ...pick, shortlisted }, resetAt: nextReset.toISOString() });
});

/* ---------- Mediated matchmaker flow ---------- */
// Either partner may choose the other once they've matched (an accepted request
// between them). Choosing commits BOTH exclusively and notifies the matchmaker.
app.post("/api/choose/:otherId", auth(true), (req, res) => {
  const me = req.user;
  if (isMatchmaker(me)) return res.status(403).json({ error: "Matchmakers don't choose." });
  const other = userById(req.params.otherId);
  if (!other || isMatchmaker(other)) return res.status(404).json({ error: "Person not found." });
  if (!isMatchedWith(me.id, other.id)) return res.status(403).json({ error: "You can only choose someone you've matched with (an accepted request)." });
  // Exclusivity: neither may already be committed to someone else.
  const mineChoice = activeChoiceOf(me.id);
  if (mineChoice && otherInChoice(mineChoice, me.id) !== other.id) return res.status(409).json({ error: "You've already chosen someone. Cancel that choice first." });
  if (activeChoiceOf(other.id) && (!mineChoice)) return res.status(409).json({ error: "This person is already committed to someone else." });
  const groom = me.gender === "Female" ? other : me;
  const bride = me.gender === "Female" ? me : other;
  let choice = mineChoice;
  if (!choice) {
    choice = { id: db.uid(), groomId: groom.id, brideId: bride.id, religion: me.religion || other.religion || "", chosenBy: me.id, status: "pending", createdAt: db.now() };
    db.data.choices.push(choice);
    db.persist();
    const mm = matchmakerFor(choice.religion);
    if (mm) notify(mm.id, "chosen", { fromId: me.id, choiceId: choice.id });
    notify(other.id, "chosen_you", { fromId: me.id });
  }
  res.json({ ok: true, choice, matchmakerFound: !!matchmakerFor(choice.religion) });
});

// Cancel my current choice (frees both parties).
app.post("/api/choose/:otherId/cancel", auth(true), (req, res) => {
  const me = req.user;
  const choice = activeChoiceOf(me.id);
  if (!choice) return res.status(404).json({ error: "No active choice found." });
  choice.status = "cancelled";
  db.data.appointments = db.data.appointments.filter((a) => a.choiceId !== choice.id);
  db.data.courses = db.data.courses.filter((c) => c.choiceId !== choice.id);
  db.persist();
  res.json({ ok: true });
});

// My current choice (groom → the bride he chose; bride → the groom who chose her).
app.get("/api/my-choice", auth(true), (req, res) => {
  const me = req.user;
  let choice = null;
  if (roleOf(me) === "groom") choice = db.data.choices.find((c) => c.groomId === me.id && c.status !== "cancelled");
  else if (roleOf(me) === "bride") choice = db.data.choices.find((c) => c.brideId === me.id && c.status !== "cancelled");
  if (!choice) return res.json({ choice: null });
  const other = roleOf(me) === "groom" ? userById(choice.brideId) : userById(choice.groomId);
  res.json({ choice: { ...choice, other: publicUser(other) } });
});

// Matchmaker: list the chosen couples awaiting an appointment for my religion.
// A couple has priority if EITHER partner is on the Pro tier.
const couplePriority = (c) => isPro(userById(c.groomId)) || isPro(userById(c.brideId));
// Order the waiting queue: Pro couples first, then first-come-first-serve.
function orderCouples(list) {
  return list.slice().sort((a, b) =>
    (couplePriority(b) ? 1 : 0) - (couplePriority(a) ? 1 : 0) ||
    (a.createdAt < b.createdAt ? -1 : 1));
}
app.get("/api/matchmaker/couples", auth(true), (req, res) => {
  const me = req.user;
  if (!isMatchmaker(me)) return res.status(403).json({ error: "Matchmakers only." });
  // Couples assigned to me: an explicit admin assignment, or (when unassigned)
  // the couples of my religion that I cover by default.
  const raw = db.data.choices.filter((c) => c.status !== "cancelled" &&
    matchmakerForChoice(c) && matchmakerForChoice(c).id === me.id);
  const couples = orderCouples(raw).map((c) => {
    const appt = apptForChoice(c);
    const course = db.data.courses.find((k) => k.choiceId === c.id) || null;
    return { id: c.id, status: c.status, createdAt: c.createdAt, priority: couplePriority(c),
      assigned: !!c.matchmakerId, religion: c.religion,
      groom: publicUser(userById(c.groomId)), bride: publicUser(userById(c.brideId)),
      appointment: appt || null, hasCourse: !!course };
  });
  const waiting = couples.filter((c) => !c.appointment).length;
  res.json({ religion: me.religion, couples, waiting, available: isAvailable(me), availability: me.availability || null });
});

// Matchmaker sets which weekdays/time/place they hold sessions, and whether
// they are currently taking couples (available).
app.post("/api/matchmaker/availability", auth(true), (req, res) => {
  const me = req.user;
  if (!isMatchmaker(me)) return res.status(403).json({ error: "Matchmakers only." });
  const b = req.body || {};
  const days = Array.isArray(b.days) ? [...new Set(b.days.map(Number).filter((d) => d >= 0 && d <= 6))].sort() : [];
  me.availability = { days, time: String(b.time || "15:00").slice(0, 5), place: String(b.place || "").slice(0, 200).trim(),
    available: b.available !== false };
  db.persist();
  res.json({ availability: me.availability, available: isAvailable(me) });
});

// Smart auto-schedule: assign every waiting couple the next available slot,
// ordered by priority (Pro first) then first-come-first-serve.
app.post("/api/matchmaker/auto-schedule", auth(true), (req, res) => {
  const me = req.user;
  if (!isMatchmaker(me)) return res.status(403).json({ error: "Matchmakers only." });
  const av = me.availability;
  if (!av || !av.days || !av.days.length) return res.status(400).json({ error: "Set your available weekdays first." });
  if (!av.place) return res.status(400).json({ error: "Set the appointment place first." });
  const waiting = orderCouples(db.data.choices.filter((c) =>
    c.status !== "cancelled" && matchmakerForChoice(c) && matchmakerForChoice(c).id === me.id &&
    !db.data.appointments.find((a) => a.choiceId === c.id)));
  if (!waiting.length) return res.json({ scheduled: 0 });
  // Build the next slot dates (one couple per slot day) starting tomorrow.
  const [hh, mm] = av.time.split(":").map(Number);
  const slots = [];
  const cur = new Date(); cur.setDate(cur.getDate() + 1); cur.setHours(hh || 15, mm || 0, 0, 0);
  let guard = 0;
  while (slots.length < waiting.length && guard < 400) {
    if (av.days.includes(cur.getDay())) slots.push(new Date(cur));
    cur.setDate(cur.getDate() + 1); guard++;
  }
  let n = 0;
  waiting.forEach((c, i) => {
    const slot = slots[i]; if (!slot) return;
    const when = slot.toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
    const appt = { id: db.uid(), choiceId: c.id, groomId: c.groomId, brideId: c.brideId, matchmakerId: me.id,
      when, whenISO: slot.toISOString(), place: av.place, note: "", auto: true, createdAt: db.now() };
    db.data.appointments.push(appt);
    c.status = "scheduled";
    notify(c.groomId, "appointment", { fromId: me.id, apptId: appt.id });
    notify(c.brideId, "appointment", { fromId: me.id, apptId: appt.id });
    n++;
  });
  db.persist();
  res.json({ scheduled: n });
});

// Matchmaker: set (or update) the in-person appointment for a chosen couple.
app.post("/api/appointments", auth(true), (req, res) => {
  const me = req.user;
  if (!isMatchmaker(me)) return res.status(403).json({ error: "Matchmakers only." });
  const b = req.body || {};
  const choice = db.data.choices.find((c) => c.id === b.choiceId && c.status !== "cancelled");
  if (!choice) return res.status(404).json({ error: "Couple not found." });
  const owner = matchmakerForChoice(choice);
  if (!owner || owner.id !== me.id) return res.status(403).json({ error: "This couple isn't assigned to you." });
  const when = String(b.when || "").trim(), place = String(b.place || "").trim();
  if (!when || !place) return res.status(400).json({ error: "Please set a date/time and a place." });
  let appt = db.data.appointments.find((a) => a.choiceId === choice.id);
  if (appt) Object.assign(appt, { when, place, note: String(b.note || "").slice(0, 400).trim(), matchmakerId: me.id, updatedAt: db.now() });
  else {
    appt = { id: db.uid(), choiceId: choice.id, groomId: choice.groomId, brideId: choice.brideId, matchmakerId: me.id,
      when, place, note: String(b.note || "").slice(0, 400).trim(), createdAt: db.now() };
    db.data.appointments.push(appt);
  }
  choice.status = "scheduled";
  db.persist();
  notify(choice.groomId, "appointment", { fromId: me.id, apptId: appt.id });
  notify(choice.brideId, "appointment", { fromId: me.id, apptId: appt.id });
  res.json({ appointment: appt });
});

// My appointments (as groom, bride, or matchmaker).
app.get("/api/appointments", auth(true), (req, res) => {
  const me = req.user;
  const out = db.data.appointments
    .filter((a) => a.groomId === me.id || a.brideId === me.id || a.matchmakerId === me.id)
    .map((a) => ({ ...a,
      groom: publicUser(userById(a.groomId)), bride: publicUser(userById(a.brideId)), matchmaker: publicUser(userById(a.matchmakerId)) }))
    .sort((x, y) => (x.createdAt < y.createdAt ? 1 : -1));
  res.json({ appointments: out });
});

/* ---------- Guided course (buy if a couple can't meet in 3 months) ---------- */
const daysSince = (iso) => (Date.now() - new Date(iso).getTime()) / (24 * 3600 * 1000);
function buildCourseSchedule() {
  // 2 classes/week (Tue & Sat) for COURSE_WEEKS weeks, starting next week.
  const slots = [];
  const start = new Date(); start.setDate(start.getDate() + 7); start.setHours(19, 0, 0, 0);
  for (let w = 0; w < COURSE_WEEKS; w++) {
    for (let d = 0; d < COURSE_PER_WEEK; d++) {
      const dt = new Date(start);
      dt.setDate(start.getDate() + w * 7 + (d === 0 ? 0 : 4)); // day 0 and +4
      slots.push(dt.toISOString());
    }
  }
  return slots;
}
// Build the course sessions from the matchmaker's chosen availability (the days
// and time they can work); falls back to the standard plan if none is set.
function buildCourseScheduleFor(mm) {
  const av = mm && mm.availability;
  if (!av || !Array.isArray(av.days) || !av.days.length) return buildCourseSchedule();
  const [hh, mn] = String(av.time || "19:00").split(":").map(Number);
  const total = COURSE_WEEKS * COURSE_PER_WEEK;
  const slots = [];
  const cur = new Date(); cur.setDate(cur.getDate() + 1); cur.setHours(hh || 19, mn || 0, 0, 0);
  let guard = 0;
  while (slots.length < total && guard < 800) {
    if (av.days.includes(cur.getDay())) slots.push(new Date(cur).toISOString());
    cur.setDate(cur.getDate() + 1); guard++;
  }
  return slots;
}
function courseView(c) {
  if (!c) return null;
  return { ...c,
    groom: publicUser(userById(c.groomId)), bride: publicUser(userById(c.brideId)), matchmaker: publicUser(userById(c.matchmakerId)) };
}
// Course status for the signed-in member's active choice.
app.get("/api/course", auth(true), (req, res) => {
  const me = req.user;
  if (isMatchmaker(me)) {
    const mine = db.data.courses.filter((c) => c.matchmakerId === me.id).map(courseView);
    return res.json({ courses: mine, price: COURSE_PRICE, currency: SUB_CURRENCY });
  }
  const choice = activeChoiceOf(me.id);
  const course = choice ? db.data.courses.find((c) => c.choiceId === choice.id) : null;
  // Anyone with an active match may take the course at any time; it becomes
  // mandatory once 3 months pass without an in-person meeting.
  const mandatory = !!(choice && daysSince(choice.createdAt) >= COURSE_GRACE_DAYS);
  const daysUntilMandatory = choice ? Math.max(0, Math.ceil(COURSE_GRACE_DAYS - daysSince(choice.createdAt))) : null;
  // Expose the couple's matchmaker so they know who's mediating and can chat.
  const mm = choice ? matchmakerForChoice(choice) : null;
  res.json({ course: courseView(course), eligible: !!(choice && !course), mandatory, daysUntilMandatory, hasChoice: !!choice,
    matchmaker: mm ? publicUser(mm) : null,
    price: COURSE_PRICE, currency: SUB_CURRENCY, weeks: COURSE_WEEKS, perWeek: COURSE_PER_WEEK });
});
// Is this member allowed to buy the guided course right now? Returns the
// active choice on success, or an { error, code } to return to the client.
// The course is open to any chosen couple; there is no waiting period.
function courseEligibility(user) {
  const choice = activeChoiceOf(user.id);
  if (!choice) return { ok: false, code: 400, error: "You need an active match to buy the course." };
  if (db.data.courses.find((c) => c.choiceId === choice.id)) return { ok: false, code: 409, error: "A course is already active for you." };
  return { ok: true, choice };
}
// Create the guided course for the member's active choice. Shared by the demo
// path and the verified-PayPal path.
function grantCourse(user, paymentId) {
  const g = courseEligibility(user);
  if (!g.ok) return { error: g.error, code: g.code };
  const choice = g.choice;
  const mm = matchmakerForChoice(choice);
  const course = {
    id: db.uid(), choiceId: choice.id, groomId: choice.groomId, brideId: choice.brideId,
    matchmakerId: mm ? mm.id : null, boughtBy: user.id, price: COURSE_PRICE, currency: SUB_CURRENCY,
    weeks: COURSE_WEEKS, perWeek: COURSE_PER_WEEK, schedule: buildCourseScheduleFor(mm), scheduleMode: "auto", zoomLink: "",
    materials: [], status: "active", createdAt: db.now(), paymentId: paymentId || null,
  };
  db.data.courses.push(course);
  db.persist();
  const partner = otherInChoice(choice, user.id);
  notify(partner, "course", { fromId: user.id });
  if (mm) notify(mm.id, "course", { fromId: user.id });
  return { course };
}
// Buy the guided course for my active choice (allowed after 3 months without a
// meeting). When PayPal is configured the client must pay first via /api/pay/*.
app.post("/api/course/buy", auth(true), (req, res) => {
  if (paypalConfigured()) return res.status(403).json({ error: "Please complete payment with PayPal to buy the course.", pay: true });
  const out = grantCourse(req.user);
  if (out.error) return res.status(out.code).json({ error: out.error });
  res.json({ course: courseView(out.course) });
});
// Matchmaker sets/updates the course Zoom link.
app.post("/api/course/:id/link", auth(true), (req, res) => {
  const me = req.user;
  const course = db.data.courses.find((c) => c.id === req.params.id);
  if (!course) return res.status(404).json({ error: "Course not found." });
  if (!isMatchmaker(me) || course.matchmakerId !== me.id) return res.status(403).json({ error: "Only the assigned matchmaker can set the link." });
  course.zoomLink = String((req.body || {}).zoomLink || "").slice(0, 400).trim();
  db.persist();
  notify(course.groomId, "course", { fromId: me.id });
  notify(course.brideId, "course", { fromId: me.id });
  res.json({ course: courseView(course) });
});
// Matchmaker sets the course session schedule: either auto-generate the
// standard 2×/week plan, or provide a custom list of session date/times.
app.post("/api/course/:id/schedule", auth(true), (req, res) => {
  const me = req.user;
  const course = db.data.courses.find((c) => c.id === req.params.id);
  if (!course) return res.status(404).json({ error: "Course not found." });
  if (!isMatchmaker(me) || course.matchmakerId !== me.id) return res.status(403).json({ error: "Only the assigned matchmaker can set the schedule." });
  const b = req.body || {};
  if (b.auto) {
    course.schedule = buildCourseScheduleFor(me);   // use the matchmaker's available days/time
    course.scheduleMode = "auto";
  } else if (Array.isArray(b.sessions)) {
    const iso = b.sessions
      .map((s) => new Date(s))
      .filter((d) => !isNaN(d.getTime()))
      .sort((x, y) => x - y)
      .slice(0, 60)
      .map((d) => d.toISOString());
    if (!iso.length) return res.status(400).json({ error: "Add at least one valid session date/time." });
    course.schedule = iso;
    course.scheduleMode = "manual";
  } else {
    return res.status(400).json({ error: "Provide auto:true or a sessions list." });
  }
  db.persist();
  notify(course.groomId, "course", { fromId: me.id });
  notify(course.brideId, "course", { fromId: me.id });
  res.json({ course: courseView(course) });
});
// Matchmaker shares a course material (document, slides, video or link).
const MATERIAL_KINDS = ["doc", "slide", "video", "link"];
app.post("/api/course/:id/materials", auth(true), (req, res) => {
  const me = req.user;
  const course = db.data.courses.find((c) => c.id === req.params.id);
  if (!course) return res.status(404).json({ error: "Course not found." });
  if (!isMatchmaker(me) || course.matchmakerId !== me.id) return res.status(403).json({ error: "Only the assigned matchmaker can share materials." });
  const b = req.body || {};
  const kind = MATERIAL_KINDS.includes(b.kind) ? b.kind : "link";
  const title = String(b.title || "").slice(0, 160).trim();
  const url = String(b.url || "").slice(0, 600).trim();
  if (!title || !url) return res.status(400).json({ error: "A title and a link/URL are required." });
  if (!/^https?:\/\//i.test(url)) return res.status(400).json({ error: "Enter a valid http(s) link." });
  if (!Array.isArray(course.materials)) course.materials = [];
  course.materials.push({ id: db.uid(), kind, title, url, addedAt: db.now() });
  db.persist();
  notify(course.groomId, "course", { fromId: me.id });
  notify(course.brideId, "course", { fromId: me.id });
  res.status(201).json({ course: courseView(course) });
});
app.delete("/api/course/:id/materials/:mid", auth(true), (req, res) => {
  const me = req.user;
  const course = db.data.courses.find((c) => c.id === req.params.id);
  if (!course) return res.status(404).json({ error: "Course not found." });
  if (!isMatchmaker(me) || course.matchmakerId !== me.id) return res.status(403).json({ error: "Only the assigned matchmaker can remove materials." });
  course.materials = (course.materials || []).filter((m) => m.id !== req.params.mid);
  db.persist();
  res.json({ course: courseView(course) });
});

// TEST/DEMO ONLY: backdate my active choice so the course becomes eligible.
app.post("/api/course/_demo-eligible", auth(true), (req, res) => {
  const choice = activeChoiceOf(req.user.id);
  if (!choice) return res.status(400).json({ error: "No active choice." });
  choice.createdAt = new Date(Date.now() - (COURSE_GRACE_DAYS + 1) * 24 * 3600 * 1000).toISOString();
  db.persist();
  res.json({ ok: true });
});

/* ---------- Admin: manage matchmakers & boost members ---------- */
const ADMIN_BOOST_DAYS = 7;
const adminGuard = (req, res) => { if (!isAdmin(req.user)) { res.status(403).json({ error: "Admins only." }); return false; } return true; };

app.get("/api/admin/overview", auth(true), (req, res) => {
  if (!adminGuard(req, res)) return;
  const users = db.data.users;
  const members = users.filter((u) => !isStaff(u));
  const mms = users.filter((u) => u.role === "matchmaker");
  const active = db.data.choices.filter((c) => c.status !== "cancelled");
  const scheduled = active.filter((c) => apptForChoice(c));
  const assigned = active.filter((c) => c.matchmakerId && userById(c.matchmakerId));
  res.json({
    members: members.length,
    verified: members.filter((u) => u.emailVerified).length,
    plus: members.filter((u) => activeTier(u) === "plus").length,
    pro: members.filter((u) => activeTier(u) === "pro").length,
    boosted: members.filter((u) => isBoosted(u)).length,
    matchmakers: mms.length,
    availableMatchmakers: mms.filter((u) => isAvailable(u)).length,
    couples: active.length,
    assignedCouples: assigned.length,
    scheduledCouples: scheduled.length,
    waitingCouples: active.length - scheduled.length,
    appointments: db.data.appointments.length,
    courses: db.data.courses.length,
  });
});

// Matchmakers — list / create / remove
app.get("/api/admin/matchmakers", auth(true), (req, res) => {
  if (!adminGuard(req, res)) return;
  const list = db.data.users.filter((u) => u.role === "matchmaker").map((u) => {
    const mine = db.data.choices.filter((c) => c.status !== "cancelled" &&
      matchmakerForChoice(c) && matchmakerForChoice(c).id === u.id);
    return {
      id: u.id, name: u.name, email: u.email, religion: u.religion, color: u.color, photo: u.photo,
      couples: mine.length,
      waiting: mine.filter((c) => !apptForChoice(c)).length,
      courses: db.data.courses.filter((c) => c.matchmakerId === u.id).length,
      available: isAvailable(u), availability: u.availability || null,
    };
  });
  res.json({ matchmakers: list, religions: db.RELIGIONS });
});

// Couples — list every active couple with its assigned matchmaker + candidates.
app.get("/api/admin/couples", auth(true), (req, res) => {
  if (!adminGuard(req, res)) return;
  const active = db.data.choices.filter((c) => c.status !== "cancelled");
  const couples = orderCouples(active).map((c) => {
    const appt = apptForChoice(c);
    const mm = matchmakerForChoice(c);
    const course = db.data.courses.find((k) => k.choiceId === c.id) || null;
    return {
      id: c.id, religion: c.religion, createdAt: c.createdAt, priority: couplePriority(c),
      groom: publicUser(userById(c.groomId)), bride: publicUser(userById(c.brideId)),
      matchmaker: mm ? { id: mm.id, name: mm.name, religion: mm.religion, color: mm.color, available: isAvailable(mm) } : null,
      assignedExplicitly: !!c.matchmakerId,
      appointment: appt ? { when: appt.when, place: appt.place } : null,
      hasCourse: !!course,
    };
  });
  const matchmakers = db.data.users.filter((u) => u.role === "matchmaker").map((u) => ({
    id: u.id, name: u.name, religion: u.religion, color: u.color,
    available: isAvailable(u), availability: u.availability || null,
    load: db.data.choices.filter((c) => c.status !== "cancelled" && matchmakerForChoice(c) && matchmakerForChoice(c).id === u.id).length,
  }));
  res.json({ couples, matchmakers });
});

// Assign (or clear) the matchmaker for a couple. Empty matchmakerId reverts to
// the religion default.
app.post("/api/admin/couples/:id/assign", auth(true), (req, res) => {
  if (!adminGuard(req, res)) return;
  const choice = db.data.choices.find((c) => c.id === req.params.id && c.status !== "cancelled");
  if (!choice) return res.status(404).json({ error: "Couple not found." });
  const mmId = String((req.body || {}).matchmakerId || "").trim();
  if (!mmId) { delete choice.matchmakerId; db.persist(); return res.json({ ok: true, cleared: true }); }
  const mm = userById(mmId);
  if (!mm || mm.role !== "matchmaker") return res.status(400).json({ error: "Choose a valid matchmaker." });
  choice.matchmakerId = mm.id;
  db.persist();
  notify(mm.id, "assigned", { fromId: choice.groomId });
  notify(choice.groomId, "matchmaker", { fromId: mm.id });
  notify(choice.brideId, "matchmaker", { fromId: mm.id });
  res.json({ ok: true, matchmaker: { id: mm.id, name: mm.name } });
});
app.post("/api/admin/matchmakers", auth(true), (req, res) => {
  if (!adminGuard(req, res)) return;
  const b = req.body || {};
  const name = String(b.name || "").trim();
  const email = String(b.email || "").trim().toLowerCase();
  const religion = String(b.religion || "").trim();
  const password = String(b.password || "");
  if (!name || !email || !religion || password.length < 6) return res.status(400).json({ error: "Name, email, religion and a 6+ character password are required." });
  if (religion.length > 40) return res.status(400).json({ error: "Religion name is too long." });
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ error: "Enter a valid email." });
  if (db.data.users.some((u) => u.email === email)) return res.status(409).json({ error: "That email is already in use." });
  const u = { id: db.uid(), email, passwordHash: bcrypt.hashSync(password, 10), name, role: "matchmaker", religion,
    gender: null, city: "Addis Ababa", country: "Ethiopia", about: `Family matchmaker for the ${religion} community.`,
    color: Number.isFinite(+b.color) ? +b.color : 3, verified: true, plan: "free", emailVerified: true, photo: null, createdAt: db.now() };
  db.data.users.push(u); db.persist();
  res.status(201).json({ matchmaker: { id: u.id, name: u.name, email: u.email, religion: u.religion } });
});
app.delete("/api/admin/matchmakers/:id", auth(true), (req, res) => {
  if (!adminGuard(req, res)) return;
  const u = userById(req.params.id);
  if (!u || u.role !== "matchmaker") return res.status(404).json({ error: "Matchmaker not found." });
  db.data.users = db.data.users.filter((x) => x.id !== u.id);
  db.persist();
  res.json({ ok: true });
});

// Members — list (searchable) and boost / unboost
app.get("/api/admin/members", auth(true), (req, res) => {
  if (!adminGuard(req, res)) return;
  const q = String(req.query.q || "").trim().toLowerCase();
  let list = db.data.users.filter((u) => !isStaff(u));
  if (q) list = list.filter((u) => [u.name, u.city, u.religion, u.profession, u.email].join(" ").toLowerCase().includes(q));
  const out = list.slice(0, 100).map((u) => ({ id: u.id, name: u.name, gender: u.gender, religion: u.religion,
    city: u.city, tier: activeTier(u), boosted: isBoosted(u), boostedUntil: isBoosted(u) ? u.boostedUntil : null, color: u.color, photo: u.photo }));
  res.json({ members: out });
});
app.post("/api/admin/boost/:id", auth(true), (req, res) => {
  if (!adminGuard(req, res)) return;
  const u = userById(req.params.id);
  if (!u || isStaff(u)) return res.status(404).json({ error: "Member not found." });
  const days = Number((req.body || {}).days) || ADMIN_BOOST_DAYS;
  u.boostedUntil = new Date(Date.now() + days * 24 * 3600 * 1000).toISOString();
  db.persist();
  res.json({ boostedUntil: u.boostedUntil });
});
app.post("/api/admin/unboost/:id", auth(true), (req, res) => {
  if (!adminGuard(req, res)) return;
  const u = userById(req.params.id);
  if (!u) return res.status(404).json({ error: "Member not found." });
  delete u.boostedUntil; db.persist();
  res.json({ ok: true });
});

// AI-powered compatibility insight between the signed-in member and a target.
// Uses Claude when configured (ANTHROPIC_API_KEY), else a transparent heuristic.
app.post("/api/ai/compatibility/:id", auth(true), async (req, res) => {
  const target = userById(req.params.id);
  if (!target) return res.status(404).json({ error: "Profile not found." });
  if (target.id === req.user.id) return res.status(400).json({ error: "That's your own profile." });
  try {
    const analysis = await ai.analyzeCompatibility(req.user, publicUser(target));
    res.json({ analysis, aiPowered: ai.aiConfigured() });
  } catch (e) {
    res.status(500).json({ error: "Could not analyse compatibility right now." });
  }
});

// AI icebreaker suggestions for chat, based on the other person's interests.
app.post("/api/ai/icebreakers/:id", auth(true), async (req, res) => {
  const target = userById(req.params.id);
  if (!target) return res.status(404).json({ error: "Profile not found." });
  if (target.id === req.user.id) return res.status(400).json({ error: "That's your own profile." });
  try {
    const data = await ai.suggestIcebreakers(req.user, publicUser(target));
    res.json({ suggestions: data.suggestions, aiPowered: ai.aiConfigured() });
  } catch (e) {
    res.status(500).json({ error: "Could not suggest messages right now." });
  }
});

/* ---------- Shortlist & interest ---------- */
app.get("/api/shortlist", auth(true), (req, res) => {
  const ids = new Set(db.data.shortlists.filter((s) => s.userId === req.user.id).map((s) => s.targetId));
  res.json({ profiles: db.data.users.filter((u) => ids.has(u.id)).map(publicUser).map((p) => ({ ...p, shortlisted: true })) });
});

app.post("/api/shortlist/:id", auth(true), (req, res) => {
  const targetId = req.params.id;
  if (!userById(targetId)) return res.status(404).json({ error: "Profile not found." });
  const list = db.data.shortlists;
  const idx = list.findIndex((s) => s.userId === req.user.id && s.targetId === targetId);
  let shortlisted;
  if (idx > -1) { list.splice(idx, 1); shortlisted = false; }
  else { list.push({ userId: req.user.id, targetId, createdAt: db.now() }); shortlisted = true; }
  db.save();
  res.json({ shortlisted });
});

// Express interest ("expressed love") — a request the recipient can accept.
app.post("/api/interest/:id", auth(true), (req, res) => {
  const toId = req.params.id;
  if (toId === req.user.id) return res.status(400).json({ error: "You cannot express interest in yourself." });
  if (isMatchmaker(req.user)) return res.status(403).json({ error: "Matchmakers don't send requests." });
  const target = userById(toId);
  if (!target || isMatchmaker(target)) return res.status(404).json({ error: "Profile not found." });
  // Exclusivity: neither party may be committed to someone else.
  if (activeChoiceOf(req.user.id)) return res.status(409).json({ error: "You're currently committed to someone. End that first." });
  if (activeChoiceOf(toId)) return res.status(409).json({ error: "This person is currently committed to someone else." });
  let it = interestBetween(req.user.id, toId);
  if (!it) {
    // Expressing interest needs at least the Plus ($50/month) tier.
    if (!canExpressInterest(req.user))
      return res.status(402).json({ error: "Upgrade to express interest — the Plus plan ($" + PLUS_PRICE + "/month) lets you send requests.", subscribe: true });
    it = { id: db.uid(), fromId: req.user.id, toId, status: "pending", createdAt: db.now() };
    db.data.interests.push(it);
    notify(toId, "interest", { fromId: req.user.id });
  }
  db.save();
  res.json({ status: it.status });
});

// Recipient accepts the interest from :id → unlocks their detailed profile for that person.
app.post("/api/interest/:id/accept", auth(true), (req, res) => {
  const fromId = req.params.id;
  const it = interestBetween(fromId, req.user.id);
  if (!it) return res.status(404).json({ error: "No pending interest from this person." });
  if (activeChoiceOf(req.user.id)) return res.status(409).json({ error: "You're already committed to someone." });
  if (activeChoiceOf(fromId)) return res.status(409).json({ error: "This person is now committed to someone else." });
  it.status = "accepted"; it.decidedAt = db.now();
  notify(fromId, "interest_accepted", { fromId: req.user.id });
  db.save();
  res.json({ status: "accepted" });
});
app.post("/api/interest/:id/decline", auth(true), (req, res) => {
  const fromId = req.params.id;
  const it = interestBetween(fromId, req.user.id);
  if (!it) return res.status(404).json({ error: "No pending interest from this person." });
  it.status = "declined"; it.decidedAt = db.now();
  db.save();
  res.json({ status: "declined" });
});

// People who have expressed interest in the signed-in user (with status so they can accept/decline).
// Seeing WHO likes you is a Premium feature — free members get only the count
// and a blurred preview (no identities leave the server).
app.get("/api/interests/received", auth(true), (req, res) => {
  const mineShort = new Set(db.data.shortlists.filter((s) => s.userId === req.user.id).map((s) => s.targetId));
  const items = db.data.interests
    .filter((i) => i.toId === req.user.id)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .map((i) => { const u = userById(i.fromId); return u ? { u, status: i.status } : null; })
    .filter(Boolean);
  const total = items.length;
  const pending = items.filter((x) => x.status === "pending").length;

  if (!isPremium(req.user)) {
    const preview = items.slice(0, 6).map(({ u }) => ({ color: u.color }));
    return res.json({ locked: true, count: total, pending, preview });
  }
  const profiles = items.map(({ u, status }) => ({ ...publicUser(u), interestStatus: status, shortlisted: mineShort.has(u.id) }));
  res.json({ locked: false, count: total, pending, profiles });
});

// Unified requests inbox: pending love interests + pending family connection
// requests the signed-in user needs to act on. Available to everyone (the
// same info already surfaces in notifications), so free members can respond.
app.get("/api/requests", auth(true), (req, res) => {
  const meId = req.user.id;
  const love = db.data.interests
    .filter((i) => i.toId === meId && i.status === "pending")
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .map((i) => { const u = userById(i.fromId); return u ? { ...publicUser(u), at: i.createdAt } : null; })
    .filter(Boolean);
  const family = db.data.users
    .filter((u) => u.id !== meId)
    .map((u) => familyCard(u, meId))
    .filter((f) => f.status === "pending_in");
  res.json({ love, family, count: love.length + family.length });
});

// Love interests the signed-in user has SENT, split by whether they accepted.
app.get("/api/interests/sent", auth(true), (req, res) => {
  const mineShort = new Set(db.data.shortlists.filter((s) => s.userId === req.user.id).map((s) => s.targetId));
  const card = (u, status) => ({ ...publicUser(u), interestStatus: status, shortlisted: mineShort.has(u.id) });
  const mine = db.data.interests
    .filter((i) => i.fromId === req.user.id)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .map((i) => { const u = userById(i.toId); return u ? { u, status: i.status } : null; })
    .filter(Boolean);
  const accepted = mine.filter((x) => x.status === "accepted").map((x) => card(x.u, x.status));
  const pending = mine.filter((x) => x.status === "pending").map((x) => card(x.u, x.status));
  const declined = mine.filter((x) => x.status === "declined").map((x) => card(x.u, x.status));
  res.json({ accepted, pending, declined, acceptedCount: accepted.length, total: mine.length });
});

/* ---------- Family members ---------- */
app.get("/api/family", auth(true), (req, res) => {
  res.json({ members: db.data.familyMembers.filter((m) => m.userId === req.user.id) });
});
app.post("/api/family", auth(true), (req, res) => {
  const b = req.body || {};
  if (!b.name || !b.relation) return res.status(400).json({ error: "Name and relation are required." });
  const m = {
    id: db.uid(), userId: req.user.id, name: String(b.name).trim(), relation: b.relation,
    age: b.age || "", profession: String(b.profession || "").trim(), company: String(b.company || "").trim(),
    city: String(b.city || "").trim(), contact: String(b.contact || "").trim(),
    notes: String(b.notes || "").trim(), photo: b.photo || null,
    color: Number.isFinite(+b.color) ? +b.color : Math.floor(Math.random() * 8), createdAt: db.now(),
  };
  db.data.familyMembers.push(m);
  db.persist();
  res.status(201).json({ member: m });
});
app.delete("/api/family/:id", auth(true), (req, res) => {
  const before = db.data.familyMembers.length;
  db.data.familyMembers = db.data.familyMembers.filter((m) => !(m.id === req.params.id && m.userId === req.user.id));
  db.persist();
  res.json({ removed: before - db.data.familyMembers.length });
});

/* ---------- Family connections (user-to-user requests) ---------- */
const familyName = (u) => "The " + (u.name.trim().split(/\s+/).slice(-1)[0] || u.name) + " Family";
function familyCard(u, meId) {
  return {
    user: publicUser(u),
    family: familyName(u),
    familyCount: db.data.familyMembers.filter((m) => m.userId === u.id).length,
    status: linkStatus(meId, u.id),
  };
}
// Browse other families + your incoming/outgoing/connected links.
app.get("/api/connections", auth(true), (req, res) => {
  const meId = req.user.id;
  const others = db.data.users.filter((u) => u.id !== meId).map((u) => familyCard(u, meId));
  res.json({
    families: others,
    connected: others.filter((f) => f.status === "connected"),
    incoming: others.filter((f) => f.status === "pending_in"),
    outgoing: others.filter((f) => f.status === "pending_out"),
  });
});
// Send a connection request to another family.
app.post("/api/connections/request/:userId", auth(true), (req, res) => {
  const otherId = req.params.userId;
  if (otherId === req.user.id) return res.status(400).json({ error: "That's your own family." });
  if (!userById(otherId)) return res.status(404).json({ error: "Family not found." });
  const st = linkStatus(req.user.id, otherId);
  if (st !== "none") return res.json({ status: st });
  db.data.familyLinks.push({ id: db.uid(), fromId: req.user.id, toId: otherId, status: "pending", createdAt: db.now() });
  notify(otherId, "connection_request", { fromId: req.user.id });
  db.save();
  res.json({ status: "pending_out" });
});
// Accept / decline an incoming request from :userId.
app.post("/api/connections/accept/:userId", auth(true), (req, res) => {
  const otherId = req.params.userId;
  const l = db.data.familyLinks.find((x) => x.fromId === otherId && x.toId === req.user.id && x.status === "pending");
  if (!l) return res.status(404).json({ error: "No pending request from this family." });
  l.status = "connected"; l.decidedAt = db.now();
  notify(otherId, "connection_accepted", { fromId: req.user.id });
  db.save();
  res.json({ status: "connected" });
});
app.post("/api/connections/decline/:userId", auth(true), (req, res) => {
  const otherId = req.params.userId;
  db.data.familyLinks = db.data.familyLinks.filter((x) => !(x.fromId === otherId && x.toId === req.user.id && x.status === "pending"));
  db.save();
  res.json({ status: "none" });
});
// See another family's members (only once connected).
app.get("/api/connections/:userId/family", auth(true), (req, res) => {
  const otherId = req.params.userId;
  if (otherId !== req.user.id && linkStatus(req.user.id, otherId) !== "connected")
    return res.status(403).json({ error: "Connect with this family first to see their members." });
  const u = userById(otherId);
  if (!u) return res.status(404).json({ error: "Family not found." });
  res.json({ family: familyName(u), members: db.data.familyMembers.filter((m) => m.userId === otherId) });
});

/* ---------- Notifications ---------- */
app.get("/api/notifications", auth(true), (req, res) => {
  const mine = db.data.notifications
    .filter((n) => n.userId === req.user.id)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .slice(0, 40)
    .map((n) => ({ id: n.id, type: n.type, read: n.read, createdAt: n.createdAt, from: n.fromId ? publicUser(userById(n.fromId)) : null, religion: (n.meta || {}).religion || null }));
  res.json({ notifications: mine, unread: mine.filter((n) => !n.read).length });
});
app.post("/api/notifications/read", auth(true), (req, res) => {
  db.data.notifications.forEach((n) => { if (n.userId === req.user.id) n.read = true; });
  db.save();
  res.json({ ok: true });
});

/* ---------- Messaging ---------- */
function addMessage(fromId, toId, body, system = false, poll = null) {
  const msg = { id: db.uid(), fromId, toId, body: String(body).slice(0, 4000), system, read: false, createdAt: db.now() };
  if (poll) msg.poll = poll;
  db.data.messages.push(msg);
  db.save();
  return msg;
}
// Validate/normalise an incoming poll payload from the client.
function sanitizePoll(p) {
  if (!p || typeof p !== "object") return null;
  const options = Array.isArray(p.options) ? p.options.map((o) => String(o).slice(0, 120)).filter(Boolean) : [];
  if (options.length !== 2) return null;
  let sc = Number(p.senderChoice);
  if (!(sc === 0 || sc === 1)) return null;
  return {
    prompt: String(p.prompt || "").slice(0, 200),
    options,
    senderChoice: sc,
    responderChoice: null,   // filled in when the recipient answers
  };
}

// List conversation partners with last message + unread count.
app.get("/api/conversations", auth(true), (req, res) => {
  const me = req.user.id;
  const threads = {};
  db.data.messages.filter((m) => m.fromId === me || m.toId === me).forEach((m) => {
    const other = m.fromId === me ? m.toId : m.fromId;
    if (!threads[other]) threads[other] = { lastAt: m.createdAt, last: m, unread: 0 };
    if (m.createdAt >= threads[other].lastAt) { threads[other].lastAt = m.createdAt; threads[other].last = m; }
    if (m.toId === me && !m.read) threads[other].unread++;
  });
  const out = Object.keys(threads).map((otherId) => {
    const u = userById(otherId);
    return {
      user: publicUser(u) || { id: otherId, name: "Unknown" },
      lastMessage: threads[otherId].last.body,
      lastAt: threads[otherId].lastAt,
      unread: threads[otherId].unread,
    };
  }).sort((a, b) => (a.lastAt < b.lastAt ? 1 : -1));
  res.json({ conversations: out });
});

// Full thread with one user; marks incoming as read.
app.get("/api/messages/:userId", auth(true), (req, res) => {
  const me = req.user.id, other = req.params.userId;
  if (!canCourseChat(req.user, userById(other))) return res.status(403).json({ error: "You can only message your matchmaker." });
  const thread = db.data.messages
    .filter((m) => (m.fromId === me && m.toId === other) || (m.fromId === other && m.toId === me))
    .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
  let changed = false;
  thread.forEach((m) => { if (m.toId === me && !m.read) { m.read = true; changed = true; } });
  if (changed) { db.save(); deliver(other, { type: "read", from: me }); } // tell sender their messages were seen
  res.json({ messages: thread, user: publicUser(userById(other)) });
});

app.post("/api/messages/:userId", auth(true), (req, res) => {
  const other = userById(req.params.userId);
  if (!other) return res.status(404).json({ error: "Recipient not found." });
  if (!canCourseChat(req.user, other)) return res.status(403).json({ error: "You can only message your matchmaker." });
  const poll = sanitizePoll((req.body || {}).poll);
  const body = String((req.body || {}).body || "").trim();
  if (!body && !poll) return res.status(400).json({ error: "Message cannot be empty." });
  const msg = addMessage(req.user.id, other.id, body || "🗳", false, poll);
  deliver(other.id, { type: "message", message: msg, from: publicUser(req.user) });
  res.status(201).json({ message: msg });
});

// Recipient answers a poll message → records their choice and reveals both.
app.post("/api/polls/:id/answer", auth(true), (req, res) => {
  const msg = db.data.messages.find((m) => m.id === req.params.id);
  if (!msg || !msg.poll) return res.status(404).json({ error: "Poll not found." });
  if (msg.toId !== req.user.id) return res.status(403).json({ error: "This poll isn't addressed to you." });
  if (msg.poll.responderChoice != null) return res.status(409).json({ error: "You already answered this poll." });
  const choice = Number((req.body || {}).choice);
  if (!(choice === 0 || choice === 1)) return res.status(400).json({ error: "Invalid choice." });
  msg.poll.responderChoice = choice;
  db.save();
  // Let the poll's author see the answer live.
  deliver(msg.fromId, { type: "pollupdate", message: msg, from: publicUser(req.user) });
  res.json({ message: msg });
});

app.get("/api/unread-count", auth(true), (req, res) => {
  res.json({ count: db.data.messages.filter((m) => m.toId === req.user.id && !m.read).length });
});

/* ---------- Presence ---------- */
app.get("/api/presence", auth(true), (req, res) => res.json({ online: [...online.keys()] }));

/* ---------- Demo reset (admin only) ---------- */
app.post("/api/reset", auth(true), async (req, res) => {
  if (!isAdmin(req.user)) return res.status(403).json({ error: "Admins only." });
  await db.reset();
  res.json({ ok: true });
});

/* ---------- Static frontend + uploads ---------- */
app.use("/uploads", express.static(UPLOAD_DIR, { maxAge: "7d" }));

/* ---------- Frontend ----------
   The React (Vite) build is the default site, served at "/" and also at "/app".
   The original vanilla site stays available at "/classic" as a fallback.
   If the React build is missing (e.g. someone forgot `npm run build`), the
   vanilla site is served at "/" instead so the app never goes dark. */
const CLIENT_DIST = path.join(ROOT, "client", "dist");
const reactBuilt = fs.existsSync(path.join(CLIENT_DIST, "index.html"));
const noCacheHtml = (res, filePath) => { if (filePath.endsWith(".html")) res.setHeader("Cache-Control", "no-cache, must-revalidate"); };

if (reactBuilt) {
  const sendReact = (req, res) => { res.setHeader("Cache-Control", "no-cache, must-revalidate"); res.sendFile(path.join(CLIENT_DIST, "index.html")); };
  // React build (base "/"): assets live at /assets/*. Serve it at the root so
  // it's the default site, and also under /app for backward-compatible links.
  app.use(express.static(CLIENT_DIST, { index: false, setHeaders: noCacheHtml }));
  app.use("/app", express.static(CLIENT_DIST, { setHeaders: noCacheHtml }));
  app.get(/^\/app(\/.*)?$/, sendReact);
  app.get("/", sendReact);
  // The classic vanilla site, kept for reference / fallback at /classic.
  app.get("/classic", (req, res) => { res.setHeader("Cache-Control", "no-cache, must-revalidate"); res.sendFile(path.join(ROOT, "index.html")); });
}

// Serve the repo's static files (classic css/js, uploads, favicon, etc.).
// index:false so a bare "/" is handled by our route above, not classic index.html.
app.use(express.static(ROOT, { index: false, extensions: ["html"], setHeaders: noCacheHtml }));

if (!reactBuilt) {
  // Fallback: no React build present — serve the classic site at "/".
  app.get("/", (req, res) => { res.setHeader("Cache-Control", "no-cache, must-revalidate"); res.sendFile(path.join(ROOT, "index.html")); });
}

/* ---------- WebSocket chat hub ---------- */
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/ws" });
const online = new Map(); // userId -> Set<ws>

function deliver(userId, payload) {
  const set = online.get(userId);
  if (!set) return;
  const data = JSON.stringify(payload);
  set.forEach((sock) => { if (sock.readyState === sock.OPEN) sock.send(data); });
}
// Broadcast to every connected client (used for presence changes).
function broadcast(payload) {
  const data = JSON.stringify(payload);
  wss.clients.forEach((sock) => { if (sock.readyState === sock.OPEN) sock.send(data); });
}

wss.on("connection", (ws) => {
  ws.userId = null;
  ws.on("message", (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch (e) { return; }

    if (msg.type === "auth") {
      try {
        const payload = jwt.verify(msg.token, JWT_SECRET);
        ws.userId = payload.id;
        const wasOffline = !online.has(ws.userId);
        if (wasOffline) online.set(ws.userId, new Set());
        online.get(ws.userId).add(ws);
        ws.send(JSON.stringify({ type: "ready", online: [...online.keys()] }));
        if (wasOffline) broadcast({ type: "presence", userId: ws.userId, online: true });
      } catch (e) { ws.send(JSON.stringify({ type: "error", error: "auth failed" })); }
      return;
    }
    if (!ws.userId) return;

    if (msg.type === "message" && msg.to && msg.body) {
      const target = userById(msg.to);
      if (!target) return;
      const saved = addMessage(ws.userId, msg.to, msg.body);
      const from = publicUser(userById(ws.userId));
      deliver(msg.to, { type: "message", message: saved, from });
      deliver(ws.userId, { type: "message", message: saved, from }); // echo to sender's other tabs
    }
    if (msg.type === "typing" && msg.to) {
      // Relay a typing start/stop to the recipient only.
      deliver(msg.to, { type: "typing", from: ws.userId, typing: msg.typing !== false });
    }
  });

  ws.on("close", () => {
    if (ws.userId && online.has(ws.userId)) {
      online.get(ws.userId).delete(ws);
      if (online.get(ws.userId).size === 0) {
        online.delete(ws.userId);
        broadcast({ type: "presence", userId: ws.userId, online: false });
      }
    }
  });
});

// Only start a long-running listener when run directly (local/Node hosts).
// On Vercel the app is imported by api/index.js and invoked per request.
if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`Family server running at http://localhost:${PORT}`);
    console.log(`PayPal: ${paypalConfigured() ? "CONFIGURED (" + (/^live$/i.test(process.env.PAYPAL_ENV || "") ? "LIVE" : "SANDBOX") + ")" : "NOT configured — payments run in demo mode. Set PAYPAL_CLIENT_ID and PAYPAL_SECRET."}`);
    console.log(`Email: ${mail.emailConfigured() ? "configured via " + mail.emailMode + " — verification emails will be sent" : "NOT configured — set BREVO_API_KEY (recommended) or SMTP_HOST/SMTP_USER/SMTP_PASS to send verification emails"}`);
  });
}

module.exports = { app, server };
