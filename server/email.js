/* =========================================================
   Family — Email delivery (verification codes)

   Two delivery paths, tried in this order:

   1) Brevo HTTP API (recommended on Render/Vercel/etc.) — set
      BREVO_API_KEY to your Brevo "API key" (starts with `xkeysib-`).
      This sends over plain HTTPS (port 443), which free hosts never
      block or throttle, so it doesn't suffer the SMTP "Connection
      timeout" that port 587 hits on free tiers.

   2) SMTP (nodemailer) — set SMTP_HOST, SMTP_PORT (default 587),
      SMTP_SECURE (true/false), SMTP_USER, SMTP_PASS.

   The from-address for both is SMTP_FROM (default "Family <SMTP_USER>")
   and MUST be a Brevo-verified sender.
   ========================================================= */
let nodemailer = null;
try { nodemailer = require("nodemailer"); } catch (e) { /* dependency missing */ }

const HOST = process.env.SMTP_HOST || "";
const PORT = Number(process.env.SMTP_PORT || 587);
const SECURE = process.env.SMTP_SECURE ? process.env.SMTP_SECURE === "true" : PORT === 465;
const USER = process.env.SMTP_USER || "";
const PASS = process.env.SMTP_PASS || "";
const FROM = process.env.SMTP_FROM || (USER ? `Family <${USER}>` : "");
const BREVO_API_KEY = process.env.BREVO_API_KEY || "";

// Parse "Family <you@domain.com>" (or a bare address) into { name, email }.
function parseFrom(from) {
  const m = /^\s*(.*?)\s*<\s*([^>]+)\s*>\s*$/.exec(from || "");
  if (m) return { name: m[1] || "Family", email: m[2].trim() };
  return { name: "Family", email: (from || "").trim() };
}
const SENDER = parseFrom(FROM);

// SMTP transport (only if fully configured).
const smtpConfigured = !!(nodemailer && HOST && USER && PASS);
let transporter = null;
if (smtpConfigured) {
  try {
    transporter = nodemailer.createTransport({
      host: HOST, port: PORT, secure: SECURE, auth: { user: USER, pass: PASS },
      // Fail fast on a bad/unreachable SMTP server so it never hangs a request.
      connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
    });
  } catch (e) { console.error("Email transport init failed:", e.message); transporter = null; }
}

// The HTTP API path needs an API key AND a verified sender address.
const apiConfigured = !!(BREVO_API_KEY && SENDER.email && typeof fetch === "function");

const emailConfigured = () => apiConfigured || !!transporter;
const emailMode = apiConfigured ? "Brevo API" : (transporter ? "SMTP" : "off");

// A 6-digit numeric verification code.
function makeCode() { return String(Math.floor(100000 + Math.random() * 900000)); }

function buildMessage(code, name) {
  const first = (name || "there").split(" ")[0];
  const subject = "Your Family verification code";
  const text = `Hi ${first},\n\nYour Family verification code is: ${code}\n\nIt expires in 15 minutes. If you didn't create an account, you can ignore this email.\n\n— The Family team`;
  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#241722">
      <h2 style="color:#e0447c;margin:0 0 8px">Family</h2>
      <p>Hi ${first},</p>
      <p>Use this code to verify your email address:</p>
      <div style="font-size:32px;font-weight:800;letter-spacing:6px;background:#fff7f2;border:1px solid #f0d6df;border-radius:12px;padding:16px;text-align:center;color:#c9184a">${code}</div>
      <p style="color:#6b5a66;font-size:14px;margin-top:16px">This code expires in 15 minutes. If you didn't create an account, you can safely ignore this email.</p>
      <p style="color:#6b5a66;font-size:13px">— The Family team</p>
    </div>`;
  return { subject, text, html };
}

// Send via Brevo's transactional HTTP API (HTTPS/443).
async function sendViaApi(to, code, name) {
  const { subject, text, html } = buildMessage(code, name);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  let resp;
  try {
    resp = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": BREVO_API_KEY,
        "content-type": "application/json",
        "accept": "application/json",
      },
      body: JSON.stringify({
        sender: SENDER,
        to: [{ email: to }],
        subject, htmlContent: html, textContent: text,
      }),
      signal: controller.signal,
    });
  } finally { clearTimeout(timer); }
  if (!resp.ok) {
    let detail = "";
    try { detail = (await resp.json()).message || ""; } catch (e) { detail = await resp.text().catch(() => ""); }
    throw new Error(`Brevo API ${resp.status}: ${detail || resp.statusText}`);
  }
}

async function sendVerificationEmail(to, code, name) {
  if (apiConfigured) return sendViaApi(to, code, name);
  if (transporter) {
    const { subject, text, html } = buildMessage(code, name);
    return void (await transporter.sendMail({ from: FROM, to, subject, text, html }));
  }
  throw new Error("Email service is not configured. Set BREVO_API_KEY (recommended) or SMTP_HOST/SMTP_USER/SMTP_PASS.");
}

module.exports = { emailConfigured, emailMode, makeCode, sendVerificationEmail };
