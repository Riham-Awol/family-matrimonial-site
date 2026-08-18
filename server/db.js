/* =========================================================
   Family — Persistence layer (auto-selected by environment)
   - Neon / Postgres (relational): when DATABASE_URL (or
     NEON_DATABASE_URL / POSTGRES_URL) is set. One real table per
     collection — row_id, id, the record as jsonb (doc), plus
     indexed columns GENERATED from the doc for SQL lookups.
   - Upstash Redis (Vercel KV) blob: when KV_REST_API_URL /
     UPSTASH_REDIS_REST_URL is configured.
   - JSON file (atomic writes): local / stateful-host fallback.
   Routes stay synchronous: server.js loads the working set into
   memory before each request (ensureLoaded) and flushes after
   (flush). Postgres flush rewrites only the tables that changed.
   ========================================================= */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const REDIS_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "";
const REDIS_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
const useRedis = !!(REDIS_URL && REDIS_TOKEN);
const REDIS_KEY = "foreverknot:db";

let redis = null;
if (useRedis) {
  try { const { Redis } = require("@upstash/redis"); redis = new Redis({ url: REDIS_URL, token: REDIS_TOKEN }); }
  catch (e) { console.error("Upstash Redis unavailable, falling back to file:", e.message); }
}

/* ---- Neon / Postgres (relational) — preferred when DATABASE_URL is set ----
   Each collection is a real table: a bigserial primary key, the record id, the
   full record as jsonb (doc), and indexed columns GENERATED from the doc for
   fast SQL lookups/reporting. The in-memory working set is hydrated on load and
   the changed tables are rewritten on flush (same load/flush model as before). */
const PG_URL = process.env.DATABASE_URL || process.env.NEON_DATABASE_URL || process.env.POSTGRES_URL || "";
const usePg = !!PG_URL;
let pool = null;
if (usePg) {
  try {
    const { Pool } = require("pg");
    const ssl = process.env.PGSSL === "disable" || /localhost|127\.0\.0\.1/.test(PG_URL)
      ? false : { rejectUnauthorized: false };
    pool = new Pool({ connectionString: PG_URL, ssl, max: 8 });
  } catch (e) { console.error("pg driver unavailable, falling back:", e.message); }
}
const tableName = (c) => c.replace(/[A-Z]/g, (m) => "_" + m.toLowerCase());
// Indexed columns generated from the jsonb document, per collection.
const PG_GEN = {
  users: { email: "doc->>'email'", role: "doc->>'role'", religion: "doc->>'religion'", gender: "doc->>'gender'", tier: "doc->>'tier'", plan: "doc->>'plan'", email_verified: "(doc->>'emailVerified')::boolean" },
  choices: { groom_id: "doc->>'groomId'", bride_id: "doc->>'brideId'", matchmaker_id: "doc->>'matchmakerId'", religion: "doc->>'religion'", status: "doc->>'status'" },
  appointments: { choice_id: "doc->>'choiceId'", groom_id: "doc->>'groomId'", bride_id: "doc->>'brideId'", matchmaker_id: "doc->>'matchmakerId'" },
  courses: { choice_id: "doc->>'choiceId'", matchmaker_id: "doc->>'matchmakerId'", status: "doc->>'status'" },
  interests: { from_id: "doc->>'fromId'", to_id: "doc->>'toId'", status: "doc->>'status'" },
  familyMembers: { user_id: "doc->>'userId'" },
  familyLinks: { from_id: "doc->>'fromId'", to_id: "doc->>'toId'", status: "doc->>'status'" },
  connections: { user_id: "doc->>'userId'" },
  messages: { from_id: "doc->>'fromId'", to_id: "doc->>'toId'", read: "(doc->>'read')::boolean" },
  notifications: { user_id: "doc->>'userId'", type: "doc->>'type'", read: "(doc->>'read')::boolean" },
  shortlists: { user_id: "doc->>'userId'", target_id: "doc->>'targetId'" },
  preferences: { user_id: "doc->>'userId'" },
  profileViews: { viewer_id: "doc->>'viewerId'", owner_id: "doc->>'ownerId'" },
};
let pgReady = false;
let collHash = {};
const hashArr = (arr) => crypto.createHash("md5").update(JSON.stringify(arr || [])).digest("hex");
const snapshotHashes = (obj) => { const h = {}; COLLECTIONS.forEach((c) => (h[c] = hashArr(obj[c]))); return h; };

async function pgInit() {
  if (pgReady) return;
  for (const coll of COLLECTIONS) {
    const t = tableName(coll), gen = PG_GEN[coll] || {};
    const genCols = Object.entries(gen).map(([name, expr]) =>
      `${name} ${/::boolean/.test(expr) ? "boolean" : "text"} GENERATED ALWAYS AS (${expr}) STORED`).join(",\n      ");
    await pool.query(`CREATE TABLE IF NOT EXISTS ${t} (
      row_id bigserial PRIMARY KEY,
      id text,
      doc jsonb NOT NULL${genCols ? ",\n      " + genCols : ""}
    )`);
    await pool.query(`CREATE INDEX IF NOT EXISTS ${t}_id_idx ON ${t}(id)`);
    for (const name of Object.keys(gen)) await pool.query(`CREATE INDEX IF NOT EXISTS ${t}_${name}_idx ON ${t}(${name})`);
  }
  await pool.query(`CREATE TABLE IF NOT EXISTS meta (key text PRIMARY KEY, val jsonb)`);
  pgReady = true;
}
async function pgHydrate() {
  const obj = {};
  for (const coll of COLLECTIONS) {
    const { rows } = await pool.query(`SELECT doc FROM ${tableName(coll)} ORDER BY row_id`);
    obj[coll] = rows.map((r) => r.doc);
  }
  try { const m = await pool.query(`SELECT key, val FROM meta`); m.rows.forEach((r) => { obj[r.key] = r.val; }); } catch (e) {}
  return obj;
}
async function pgWriteColl(client, coll) {
  const t = tableName(coll), arr = cache[coll] || [];
  await client.query(`DELETE FROM ${t}`);
  for (let i = 0; i < arr.length; i += 400) {
    const chunk = arr.slice(i, i + 400), vals = [], params = [];
    chunk.forEach((rec, j) => { vals.push(`($${j * 2 + 1}, $${j * 2 + 2}::jsonb)`); params.push(rec.id || null, JSON.stringify(rec)); });
    await client.query(`INSERT INTO ${t}(id, doc) VALUES ${vals.join(",")}`, params);
  }
  collHash[coll] = hashArr(arr);
}
async function pgFlush(all) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const coll of COLLECTIONS) {
      if (!all && hashArr(cache[coll]) === collHash[coll]) continue;
      await pgWriteColl(client, coll);
    }
    // Persist meta scalars so they survive hydrate (else the version gate would
    // re-wipe on every restart).
    await client.query(
      `INSERT INTO meta(key, val) VALUES ('_demoScenarios', $1), ('_seedVersion', $2)
       ON CONFLICT (key) DO UPDATE SET val = EXCLUDED.val`,
      [JSON.stringify(cache._demoScenarios === true), JSON.stringify(cache._seedVersion ?? null)]
    );
    await client.query("COMMIT");
  } catch (e) { try { await client.query("ROLLBACK"); } catch (_) {} throw e; }
  finally { client.release(); }
}

// Vercel's filesystem is read-only except /tmp.
const DATA_DIR = process.env.VERCEL ? "/tmp/fk-data" : path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "db.json");
try { if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true }); } catch (e) {}

const uid = () => crypto.randomBytes(9).toString("base64url");
const now = () => new Date().toISOString();

const COLLECTIONS = ["users", "familyMembers", "connections", "familyLinks", "messages", "interests", "shortlists", "preferences", "notifications", "profileViews", "choices", "appointments", "courses"];

// Bump to force existing databases to wipe demo data and reseed the current set
// on next load (used to clear any duplicated seed and roll out new scenarios).
const SEED_VERSION = 4;

// Religions/beliefs used for strict same-group matching. Each has one matchmaker.
const RELIGIONS = ["Muslim", "Orthodox Christian", "Protestant", "Catholic", "Other"];

// Pre-made staff accounts: one matchmaker per religion plus the platform admin.
const STAFF = [
  { email: "matchmaker.orthodox@entewawek.demo", name: "Selam Bekele", role: "matchmaker", religion: "Orthodox Christian", color: 3 },
  { email: "matchmaker.muslim@entewawek.demo", name: "Kedir Ahmed", role: "matchmaker", religion: "Muslim", color: 6 },
  { email: "matchmaker.protestant@entewawek.demo", name: "Hanna Girma", role: "matchmaker", religion: "Protestant", color: 4 },
  { email: "matchmaker.catholic@entewawek.demo", name: "Yohannes Tesfaye", role: "matchmaker", religion: "Catholic", color: 1 },
  { email: "admin@entewawek.demo", name: "Family Admin", role: "admin", color: 2 },
];
function buildStaffUser(s) {
  const bcrypt = require("bcryptjs");
  return {
    id: uid(), email: s.email, passwordHash: bcrypt.hashSync("password123", 10),
    name: s.name, role: s.role, religion: s.religion || "", gender: null,
    city: "Addis Ababa", country: "Ethiopia",
    about: s.role === "admin" ? "Platform administrator." : `Family matchmaker for the ${s.religion} community.`,
    color: s.color, verified: true, plan: "free", emailVerified: true, photo: null, createdAt: now(),
  };
}

/* ---- Seed data (fresh install, or on a SEED_VERSION bump) ---- */
function seed() {
  const bcrypt = require("bcryptjs");
  const hash = bcrypt.hashSync("password123", 10);
  const soon = (days) => new Date(Date.now() + days * 864e5).toISOString();

  const db = {};
  COLLECTIONS.forEach((k) => (db[k] = []));

  const PEOPLE = [
    // — Muslim —
    { email: "ananya@entewawek.demo", name: "Ananya Sharma", gender: "Female", birthPlace: "Harar, Ethiopia", religion: "Muslim", profession: "Doctor", city: "Addis Ababa", country: "Ethiopia", community: "Amhara", about: "A pediatrician who loves classical dance, travel and family gatherings. Looking for a caring, ambitious partner who values family.", color: 0, verified: true, plan: "premium" },
    { email: "rohan@entewawek.demo", name: "Rohan Mehta", gender: "Male", birthPlace: "Dire Dawa, Ethiopia", religion: "Muslim", profession: "Software Engineer", city: "Dubai", country: "United Arab Emirates", community: "Harari", about: "Tech lead at a startup, foodie and weekend trekker. Seeking a like-minded partner to share adventures and build a warm home.", color: 2, verified: true },
    { email: "fatima@entewawek.demo", name: "Fatima Khan", gender: "Female", birthPlace: "London, United Kingdom", religion: "Muslim", profession: "Architect", city: "London", country: "United Kingdom", community: "Diaspora", about: "Designing spaces by day, painting by night. Family-oriented and independent. Hoping to find someone kind and grounded.", color: 7, verified: true, plan: "premium" },
    { email: "zayd@entewawek.demo", name: "Zayd Ali", gender: "Male", birthPlace: "Jimma, Ethiopia", religion: "Muslim", profession: "Civil Engineer", city: "Jeddah", country: "Saudi Arabia", community: "Oromo", about: "Building bridges — literally. Enjoy poetry, road trips and home-cooked meals. Hoping to find a supportive, cheerful partner.", color: 6, verified: true },
    { email: "amir@entewawek.demo", name: "Amir Yusuf", gender: "Male", birthPlace: "Harar, Ethiopia", religion: "Muslim", profession: "Pharmacist", city: "Addis Ababa", country: "Ethiopia", community: "Harari", about: "Calm, curious and close to my family. I love football, history podcasts and cooking for friends.", color: 3, verified: true },
    { email: "sumeya@entewawek.demo", name: "Sumeya Nuru", gender: "Female", birthPlace: "Adama, Ethiopia", religion: "Muslim", profession: "Nurse", city: "Adama", country: "Ethiopia", community: "Oromo", about: "Warm-hearted nurse who loves gardening and Friday family lunches. Looking for a gentle, honest partner.", color: 5, verified: true, tier: "plus" },
    { email: "bilal@entewawek.demo", name: "Bilal Ahmed", gender: "Male", birthPlace: "Dire Dawa, Ethiopia", religion: "Muslim", profession: "Accountant", city: "Djibouti", country: "Djibouti", community: "Somali", about: "Practical and patient. I value faith, family and a good sense of humour.", color: 1, verified: false },
    { email: "hanan@entewawek.demo", name: "Hanan Kedir", gender: "Female", birthPlace: "Jimma, Ethiopia", religion: "Muslim", profession: "Teacher", city: "Jimma", country: "Ethiopia", community: "Oromo", about: "Primary-school teacher, bookworm and amateur baker. Seeking a kind, ambitious companion.", color: 4, verified: true },
    // — Orthodox Christian —
    { email: "arjun@entewawek.demo", name: "Arjun Nair", gender: "Male", birthPlace: "Bahir Dar, Ethiopia", religion: "Orthodox Christian", profession: "Chartered Accountant", city: "Toronto", country: "Canada", community: "Diaspora", about: "Numbers person with a love for music and running. Close to my family and looking for a genuine, easygoing life partner.", color: 3, verified: true },
    { email: "priya@entewawek.demo", name: "Priya Reddy", gender: "Female", birthPlace: "Gondar, Ethiopia", religion: "Orthodox Christian", profession: "Marketing Manager", city: "Mumbai", country: "India", community: "Diaspora", about: "Storyteller and coffee enthusiast. Value honesty, humour and ambition. Excited to meet someone who feels like home.", color: 4, verified: true },
    { email: "kabir@entewawek.demo", name: "Kabir Singh", gender: "Male", birthPlace: "Addis Ababa, Ethiopia", religion: "Orthodox Christian", profession: "Entrepreneur", city: "New York", country: "United States", community: "Diaspora", about: "Running a sustainable fashion label. Fitness lover, dog dad, optimist. Seeking a partner who dreams big and laughs often.", color: 1, verified: true, plan: "premium" },
    { email: "dawit@entewawek.demo", name: "Dawit Bekele", gender: "Male", birthPlace: "Bahir Dar, Ethiopia", religion: "Orthodox Christian", profession: "Doctor", city: "Bahir Dar", country: "Ethiopia", community: "Amhara", about: "Physician who loves the highlands, coffee ceremonies and long runs by Lake Tana.", color: 2, verified: true },
    { email: "selam@entewawek.demo", name: "Selamawit Tesfaye", gender: "Female", birthPlace: "Gondar, Ethiopia", religion: "Orthodox Christian", profession: "Architect", city: "Addis Ababa", country: "Ethiopia", community: "Amhara", about: "Designer of homes and dreamer of gardens. Faithful, playful and family-first.", color: 0, verified: true, tier: "pro" },
    { email: "yonas@entewawek.demo", name: "Yonas Haile", gender: "Male", birthPlace: "Mekelle, Ethiopia", religion: "Orthodox Christian", profession: "Pilot", city: "Addis Ababa", country: "Ethiopia", community: "Tigray", about: "See the world from above but grounded at heart. Looking for a partner to explore life with.", color: 6, verified: true },
    { email: "marta@entewawek.demo", name: "Marta Girma", gender: "Female", birthPlace: "Hawassa, Ethiopia", religion: "Orthodox Christian", profession: "Lawyer", city: "Hawassa", country: "Ethiopia", community: "Sidama", about: "Advocate by profession, peacemaker by nature. I love music, family and honest conversation.", color: 7, verified: false },
    // — Protestant —
    { email: "meera@entewawek.demo", name: "Meera Iyer", gender: "Female", birthPlace: "Hawassa, Ethiopia", religion: "Protestant", profession: "Teacher", city: "Nairobi", country: "Kenya", community: "Diaspora", about: "Primary school teacher who adores books and the beach. Warm, patient and family-first. Looking for a gentle, sincere soul.", color: 5, verified: false },
    { email: "nahom@entewawek.demo", name: "Nahom Tadesse", gender: "Male", birthPlace: "Addis Ababa, Ethiopia", religion: "Protestant", profession: "Software Engineer", city: "Addis Ababa", country: "Ethiopia", community: "Gurage", about: "Worship-team guitarist and weekend hiker. Building a life rooted in faith and kindness.", color: 3, verified: true, tier: "plus" },
    { email: "kalkidan@entewawek.demo", name: "Kalkidan Alemu", gender: "Female", birthPlace: "Bishoftu, Ethiopia", religion: "Protestant", profession: "Graphic Designer", city: "Addis Ababa", country: "Ethiopia", community: "Amhara", about: "Creative soul who loves colour, choir and coffee. Seeking a caring, faithful partner.", color: 4, verified: true },
    { email: "eyeru@entewawek.demo", name: "Eyerusalem Solomon", gender: "Female", birthPlace: "Adama, Ethiopia", religion: "Protestant", profession: "Accountant", city: "Adama", country: "Ethiopia", community: "Oromo", about: "Organised, cheerful and devoted to family. Love volunteering and Sunday lunches.", color: 1, verified: false },
    // — Catholic —
    { email: "filippos@entewawek.demo", name: "Filippos Abebe", gender: "Male", birthPlace: "Emdibir, Ethiopia", religion: "Catholic", profession: "Agronomist", city: "Addis Ababa", country: "Ethiopia", community: "Gurage", about: "Grow things and grow with people. Faith, family and the land are my roots.", color: 2, verified: true },
    { email: "rahel@entewawek.demo", name: "Rahel Gebre", gender: "Female", birthPlace: "Emdibir, Ethiopia", religion: "Catholic", profession: "Midwife", city: "Hawassa", country: "Ethiopia", community: "Gurage", about: "Bringing new life into the world; hoping to build one of my own with the right person.", color: 5, verified: true, tier: "plus" },
    { email: "samuel@entewawek.demo", name: "Samuel Fikru", gender: "Male", birthPlace: "Addis Ababa, Ethiopia", religion: "Catholic", profession: "University Lecturer", city: "Addis Ababa", country: "Ethiopia", community: "Amhara", about: "Teacher of philosophy, lover of jazz and long walks. Seeking a thoughtful, warm partner.", color: 6, verified: false },
    // — Other —
    { email: "liya@entewawek.demo", name: "Liya Mekonnen", gender: "Female", birthPlace: "Bishoftu, Ethiopia", religion: "Other", profession: "Journalist", city: "Addis Ababa", country: "Ethiopia", community: "Oromo", about: "Storyteller and traditionalist. Proud of my heritage and looking for a partner who shares my values.", color: 0, verified: true },
  ];

  PEOPLE.forEach((u) => {
    const role = u.gender === "Female" ? "bride" : "groom";
    const details = {
      familyOrigin: u.birthPlace || u.city,
      familyLocation: u.city,
      familyEthnicity: u.community || "Ethiopian",
      familyReligion: u.religion,
      familyPractice: "practicing",
      familyLifestyle: "balanced",
      numSiblings: 3,
      familyEducation: "master",
      familyEconomic: "comfortable",
      familyDescription: "Close-knit, education-oriented family with deep religious practice and community involvement.",
      fatherStatus: "living",
      fatherEdu: "bachelor",
      fatherProf: "Civil Service / Business",
      motherStatus: "living",
      motherEdu: "bachelor",
      motherProf: "Education / Healthcare",
      prevMarital: "never",
      marriageReadiness: "now",
      careerStage: "established",
      financialStage: "stable",
      familyResponsibility: "moderate",
      applicantEthnicity: u.community || "Ethiopian",
      culturalLifestyle: "balanced",
      nativeLanguage: "Amharic",
      otherLanguages: "English",
      highestEducation: "master",
      degreeTitle: "Master's Degree",
      employmentStatus: "Full-Time Employed",
      occupation: u.profession,
      marriageTimeline: "now",
      wantChildren: "yes",
      parentingStyle: "balanced",
      agePref: "lifestage",
    };
    const rec = { photo: null, emailVerified: true, plan: "free", createdAt: now(), ...u, details, id: uid(), role, passwordHash: hash };
    if (rec.tier && !rec.tierUntil) rec.tierUntil = soon(30);
    db.users.push(rec);
  });

  const byEmail = (e) => db.users.find((u) => u.email === e);

  // Rich detail + preferences for demo bride (Ananya).
  const ananya = byEmail("ananya@entewawek.demo");
  if (ananya) {
    ananya.details = {
      ...ananya.details,
      familyOrigin: "Harar, Ethiopia",
      familyLocation: "Addis Ababa",
      familyEthnicity: "Amhara",
      familyReligion: "Muslim",
      familyPractice: "practicing",
      familyLifestyle: "balanced",
      numSiblings: 3,
      familyEducation: "master",
      familyEconomic: "comfortable",
      familyDescription: "Close-knit, highly educated Muslim family with strong focus on faith, ethics, and mutual support.",
      fatherStatus: "living", fatherEdu: "bachelor", fatherProf: "Retired Banker",
      motherStatus: "living", motherEdu: "bachelor", motherProf: "School Principal",
      dob: "1997-04-15",
      marriageReadiness: "now", careerStage: "established", financialStage: "stable", familyResponsibility: "moderate",
      highestEducation: "master", degreeTitle: "Doctor of Medicine (M.D.)", fieldOfStudy: "Medicine",
      occupation: "Doctor", employmentStatus: "Full-Time Pediatrician",
      nativeLanguage: "Amharic", otherLanguages: "English, Arabic",
      marriageTimeline: "now", wantChildren: "yes", parentingStyle: "balanced",
      agePref: "lifestage",
    };
    db.preferences.push({ userId: ananya.id, gender: "Male", cities: ["Addis Ababa", "Dubai"], communities: ["Harari", "Oromo"], professions: ["Engineer", "Doctor", "Entrepreneur"], updatedAt: now() });
  }


  // Family trees for several members so "My Family" / Connections have content.
  const fam = (email, members) => { const u = byEmail(email); if (u) members.forEach((m) => db.familyMembers.push({ id: uid(), userId: u.id, photo: null, contact: "", notes: "", createdAt: now(), ...m })); };
  fam("ananya@entewawek.demo", [
    { name: "Rajiv Sharma", relation: "Father", age: 58, profession: "Retired Banker", company: "Awash Bank", city: "Addis Ababa", notes: "Loves gardening and morning walks.", color: 0 },
    { name: "Sunita Sharma", relation: "Mother", age: 54, profession: "School Principal", company: "Green Valley School", city: "Addis Ababa", notes: "The heart of our home.", color: 4 },
    { name: "Aditya Sharma", relation: "Brother", age: 24, profession: "Data Analyst", company: "Infotech", city: "Adama", notes: "Football fanatic.", color: 2 },
  ]);
  fam("rohan@entewawek.demo", [
    { name: "Anil Mehta", relation: "Father", age: 60, profession: "Retired Professor", city: "Dire Dawa", color: 3 },
    { name: "Leila Mehta", relation: "Mother", age: 56, profession: "Homemaker", city: "Dire Dawa", color: 6 },
  ]);
  fam("fatima@entewawek.demo", [
    { name: "Amina Khan", relation: "Mother", age: 57, profession: "Teacher", city: "London", color: 1 },
    { name: "Yusuf Khan", relation: "Brother", age: 29, profession: "Pharmacist", city: "London", color: 6 },
  ]);
  fam("dawit@entewawek.demo", [
    { name: "Bekele Alemu", relation: "Father", age: 62, profession: "Farmer", city: "Bahir Dar", color: 2 },
    { name: "Tsehay Bekele", relation: "Mother", age: 58, profession: "Weaver", city: "Bahir Dar", color: 5 },
  ]);
  fam("selam@entewawek.demo", [
    { name: "Tesfaye Alemu", relation: "Father", age: 61, profession: "Priest", city: "Gondar", color: 3 },
    { name: "Aster Tesfaye", relation: "Mother", age: 55, profession: "Nurse", city: "Gondar", color: 7 },
  ]);

  // Pre-made staff: one matchmaker per faith plus the platform admin.
  STAFF.forEach((s) => db.users.push(buildStaffUser(s)));

  seedDemoScenarios(db);
  db._demoScenarios = true;
  db._seedVersion = SEED_VERSION;
  return db;
}

// A demo Zoom-course schedule: 2 classes/week (Tue & Sat) for 8 weeks at 19:00.
function demoCourseSchedule() {
  const slots = [];
  const start = new Date(); start.setDate(start.getDate() + 7); start.setHours(19, 0, 0, 0);
  for (let w = 0; w < 8; w++) for (const off of [0, 4]) {
    const d = new Date(start); d.setDate(start.getDate() + w * 7 + off); slots.push(d.toISOString());
  }
  return slots;
}
// Pre-load ready-made scenarios so demo accounts show real states across the
// whole flow: scheduled appointment, active course, couples still waiting,
// matched-but-not-chosen pairs, pending love requests, likes/visitors, a
// boosted profile and family connections. Idempotent — skips a pair if either
// partner is already committed or a duplicate interest already exists.
function seedDemoScenarios(obj) {
  const byEmail = (e) => obj.users.find((u) => u.email === e);
  const mmFor = (rel) => obj.users.find((u) => u.role === "matchmaker" && u.religion === rel);
  const committed = (id) => obj.choices.some((c) => (c.groomId === id || c.brideId === id) && c.status !== "cancelled");
  const hasInterest = (a, b) => obj.interests.some((i) => (i.fromId === a && i.toId === b) || (i.fromId === b && i.toId === a));
  const fmtWhen = (d) => d.toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString();

  // A committed (chosen) couple, optionally with a status other than "pending".
  function couple(groomEmail, brideEmail, religion, status, createdAt) {
    const g = byEmail(groomEmail), b = byEmail(brideEmail), mm = mmFor(religion);
    if (!g || !b || !mm || committed(g.id) || committed(b.id)) return null;
    const choice = { id: uid(), groomId: g.id, brideId: b.id, religion, matchmakerId: mm.id, chosenBy: g.id, status: status || "pending", createdAt: createdAt || now() };
    obj.choices.push(choice);
    if (!hasInterest(g.id, b.id)) obj.interests.push({ id: uid(), fromId: g.id, toId: b.id, status: "accepted", createdAt: createdAt || now() });
    return { g, b, mm, choice };
  }
  const like = (fromEmail, toEmail, status, when) => {
    const f = byEmail(fromEmail), t = byEmail(toEmail);
    if (f && t && !hasInterest(f.id, t.id)) obj.interests.push({ id: uid(), fromId: f.id, toId: t.id, status: status || "pending", createdAt: when || now() });
  };

  // 1) Chosen + scheduled in-person appointment (Muslim).
  const s1 = couple("zayd@entewawek.demo", "fatima@entewawek.demo", "Muslim", "scheduled");
  if (s1) { const when = new Date(); when.setDate(when.getDate() + 5); when.setHours(15, 0, 0, 0);
    obj.appointments.push({ id: uid(), choiceId: s1.choice.id, groomId: s1.g.id, brideId: s1.b.id, matchmakerId: s1.mm.id,
      when: fmtWhen(when), whenISO: when.toISOString(), place: "Family office, Bole, Addis Ababa", note: "First introduction meeting — please arrive 10 minutes early.", createdAt: now() }); }

  // 2) Chosen 100 days ago + active guided Zoom course (Orthodox).
  const s2 = couple("arjun@entewawek.demo", "priya@entewawek.demo", "Orthodox Christian", "pending", daysAgo(100));
  if (s2) obj.courses.push({ id: uid(), choiceId: s2.choice.id, groomId: s2.g.id, brideId: s2.b.id, matchmakerId: s2.mm.id, boughtBy: s2.g.id,
    price: "80", currency: "USD", weeks: 8, perWeek: 2, schedule: demoCourseSchedule(), scheduleMode: "auto", zoomLink: "https://zoom.us/j/9876543210", status: "active", createdAt: daysAgo(100) });

  // 3) Chosen but still WAITING for the matchmaker to set an appointment.
  couple("dawit@entewawek.demo", "selam@entewawek.demo", "Orthodox Christian", "pending");
  couple("nahom@entewawek.demo", "kalkidan@entewawek.demo", "Protestant", "pending");
  couple("filippos@entewawek.demo", "rahel@entewawek.demo", "Catholic", "pending");

  // 4) Matched (accepted interest) but not yet chosen — they can still Choose.
  like("amir@entewawek.demo", "sumeya@entewawek.demo", "accepted", daysAgo(3));

  // 5) Pending love requests (show up in the recipient's Requests / Who-likes-you).
  like("bilal@entewawek.demo", "hanan@entewawek.demo", "pending", daysAgo(1));
  like("rohan@entewawek.demo", "ananya@entewawek.demo", "pending", daysAgo(1));
  like("amir@entewawek.demo", "ananya@entewawek.demo", "pending", daysAgo(2));

  // 6) Profile visitors for Ananya (populates her Pro "Who viewed me").
  const ananya = byEmail("ananya@entewawek.demo");
  ["rohan", "zayd", "amir", "kabir"].forEach((k, i) => { const v = byEmail(k + "@entewawek.demo"); if (v && ananya) obj.profileViews.push({ id: uid(), viewerId: v.id, ownerId: ananya.id, at: daysAgo(i), seenByOwner: false }); });

  // 7) A boosted (Spotlight) profile.
  const kabir = byEmail("kabir@entewawek.demo"); if (kabir) kabir.boostedUntil = new Date(Date.now() + 2 * 864e5).toISOString();

  // 8) Family connections: one accepted, one pending request.
  const rohan = byEmail("rohan@entewawek.demo");
  if (ananya && rohan) obj.familyLinks.push({ id: uid(), fromId: ananya.id, toId: rohan.id, status: "accepted", createdAt: daysAgo(10) });
  if (kabir && ananya) obj.familyLinks.push({ id: uid(), fromId: kabir.id, toId: ananya.id, status: "pending", createdAt: daysAgo(2) });
}

function normalize(obj) {
  COLLECTIONS.forEach((k) => { if (!Array.isArray(obj[k])) obj[k] = []; });
  // Safety net: drop duplicate users by email (keeps the first) and prune any
  // child rows that referenced the removed copies. Guards against a past
  // double-seed so the same profile never appears twice.
  const seenEmail = new Set(), removed = new Set();
  obj.users = obj.users.filter((u) => {
    if (!u || !u.email) return true;
    if (seenEmail.has(u.email)) { removed.add(u.id); return false; }
    seenEmail.add(u.email); return true;
  });
  if (removed.size) {
    dirty = true;
    const ok = (id) => !removed.has(id);
    obj.familyMembers = obj.familyMembers.filter((m) => ok(m.userId));
    obj.preferences = obj.preferences.filter((p) => ok(p.userId));
    obj.interests = obj.interests.filter((i) => ok(i.fromId) && ok(i.toId));
    obj.choices = obj.choices.filter((c) => ok(c.groomId) && ok(c.brideId));
    obj.appointments = obj.appointments.filter((a) => ok(a.groomId) && ok(a.brideId));
    obj.courses = obj.courses.filter((c) => ok(c.groomId) && ok(c.brideId));
    obj.familyLinks = obj.familyLinks.filter((x) => ok(x.fromId) && ok(x.toId));
    obj.profileViews = obj.profileViews.filter((v) => ok(v.viewerId) && ok(v.ownerId));
    obj.shortlists = obj.shortlists.filter((s) => ok(s.userId));
    obj.notifications = obj.notifications.filter((n) => ok(n.userId));
    obj.connections = obj.connections.filter((c) => ok(c.userId));
  }
  // Heal demo accounts seeded before the ForeverKnot → Family rename so the
  // sample-login buttons (now @entewawek.demo) keep working on old databases.
  (obj.users || []).forEach((u) => {
    if (typeof u.email === "string" && u.email.endsWith("@foreverknot.demo")) {
      u.email = u.email.slice(0, -"@foreverknot.demo".length) + "@entewawek.demo";
      dirty = true;
    }
  });
  // Recreate any missing pre-made staff accounts (matchmakers + admin) so
  // databases seeded before these roles existed can still sign in as them.
  const have = new Set((obj.users || []).map((u) => u.email));
  STAFF.forEach((s) => {
    if (!have.has(s.email)) { obj.users.push(buildStaffUser(s)); dirty = true; }
  });
  // One-time: pre-load the demo scenarios (scheduled appointment + active
  // course) so existing databases show the new states too.
  if (!obj._demoScenarios) {
    obj._demoScenarios = true;
    seedDemoScenarios(obj);
    dirty = true;
  }
  return obj;
}

/* ---- State ---- */
let cache = null;
let dirty = false;
let loadedOnce = false;

function loadFileSync() {
  try {
    if (fs.existsSync(DB_FILE)) return normalize(JSON.parse(fs.readFileSync(DB_FILE, "utf8")));
  } catch (e) { console.error("DB file read failed, reseeding:", e.message); }
  const s = seed();
  try { writeFileSync(s); } catch (e) {}
  return s;
}
function writeFileSync(obj) {
  const tmp = DB_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
  fs.renameSync(tmp, DB_FILE);
}

// Re-seed from scratch (wipe) — used on first run and on a SEED_VERSION bump.
async function reseedInto(pg) {
  cache = seed(); collHash = {}; dirty = true;
  if (pg) { await pgFlush(true); dirty = false; } else { await flush(); }
}

/* Async: ensure the blob is in memory (called before each request).
   Single-flight: concurrent callers on a cold start share ONE load, so the
   seed can never be inserted twice (which used to duplicate every profile). */
let loadingPromise = null;
async function ensureLoaded() {
  if (cache) return cache;
  if (loadingPromise) return loadingPromise;
  loadingPromise = (async () => {
    if (usePg && pool) {
      try {
        await pgInit();
        const obj = await pgHydrate();
        if (!obj.users || !obj.users.length) {
          await reseedInto(true);
        } else if (obj._seedVersion !== SEED_VERSION) {
          await reseedInto(true);              // stale/duplicated data → fresh reseed
        } else {
          collHash = snapshotHashes(obj);
          cache = normalize(obj);
          if (dirty) await flush();            // normalize() may have self-healed rows
        }
        loadedOnce = true; return cache;
      } catch (e) {
        console.error("Postgres load failed, falling back to file:", e.message);
        cache = loadFileSync();
      }
    } else if (redis) {
      try {
        const blob = await redis.get(REDIS_KEY); // @upstash/redis auto-parses JSON
        if (blob && typeof blob === "object") {
          cache = normalize(blob);
          if (cache._seedVersion !== SEED_VERSION) await reseedInto(false);
          else if (dirty) await flush();
        } else {
          await reseedInto(false);             // first run — persist the seed
        }
      } catch (e) { console.error("Redis load failed, using file:", e.message); cache = loadFileSync(); }
    } else {
      cache = loadFileSync();
      if (cache._seedVersion !== SEED_VERSION) await reseedInto(false);
    }
    loadedOnce = true;
    return cache;
  })();
  try { return await loadingPromise; }
  finally { loadingPromise = null; }
}

/* Async: persist if dirty (called after each request). */
async function flush() {
  if (!cache || !dirty) return;
  dirty = false;
  try {
    if (usePg && pool) await pgFlush(false);
    else if (redis) await redis.set(REDIS_KEY, cache);
    else writeFileSync(cache);
  } catch (e) { console.error("DB flush failed:", e.message); dirty = true; }
}

/* Sync data accessor. In Redis mode the request middleware guarantees a
   prior ensureLoaded(); as a safety net we lazily seed if untouched. */
function data() {
  if (!cache) cache = (usePg || redis) ? seed() : loadFileSync();
  return cache;
}

function markDirty() {
  dirty = true;
  // In plain file mode keep the old synchronous durability guarantee.
  // Redis and Postgres persist asynchronously via flush() after each request.
  if (!redis && !usePg && cache) { try { writeFileSync(cache); dirty = false; } catch (e) {} }
}

// Real connectivity check for /api/health — writes then reads a ping key.
async function ping() {
  if (usePg && pool) {
    try { await pool.query("SELECT 1"); return { store: "postgres", connected: true }; }
    catch (e) { return { store: "postgres", connected: false, error: e.message }; }
  }
  if (!redis) return { store: "file", connected: true };
  try {
    const stamp = now();
    await redis.set(REDIS_KEY + ":ping", stamp);
    const back = await redis.get(REDIS_KEY + ":ping");
    return { store: "redis", connected: back === stamp };
  } catch (e) {
    return { store: "redis", connected: false, error: e.message };
  }
}

const db = {
  uid, now, useRedis, usePg, ensureLoaded, flush, ping, RELIGIONS,
  get data() { return data(); },
  save: markDirty,      // debounced-ish; now marks dirty (+ sync file write locally)
  persist: markDirty,
  async reset() { cache = seed(); collHash = {}; dirty = true; await flush(); return cache; },
};

module.exports = db;
