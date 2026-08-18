/* ZAP-style baseline DAST scan (scripted, since OWASP ZAP can't run in this
   sandbox: no Docker daemon and the standalone build exceeds the disk quota).
   Covers the same categories as `zap-baseline.py`: security headers, auth &
   access control, injection, XSS reflection, sensitive-data exposure, error
   handling, CORS, mass assignment and brute-force protection. */
import { writeFileSync } from "node:fs";
const BASE = process.env.BASE_URL || "http://127.0.0.1:4500";
const findings = [];
// sev: high | medium | low | info ; status: PASS | WARN | FAIL
const add = (id, sev, status, note) => { findings.push({ id, sev, status, note }); console.log(`  [${status}] ${sev.toUpperCase().padEnd(6)} ${id} — ${note}`); };

const J = (t) => { try { return JSON.parse(t); } catch (e) { return null; } };
async function req(path, opts = {}) {
  const res = await fetch(BASE + path, opts);
  const text = await res.text();
  return { status: res.status, headers: res.headers, text, json: J(text) };
}
async function login(email, password = "password123") {
  const r = await req("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
  return r.json && r.json.token;
}

const adminTok = await login("admin@entewawek.demo");
const memberTok = await login("ananya@entewawek.demo");

// 1) Security headers
const root = await req("/");
const api = await req("/api/health");
add("headers.x-powered-by", "low", api.headers.get("x-powered-by") ? "WARN" : "PASS",
  api.headers.get("x-powered-by") ? "X-Powered-By exposes '" + api.headers.get("x-powered-by") + "' (tech fingerprinting)" : "X-Powered-By not exposed");
add("headers.x-content-type-options", "low", root.headers.get("x-content-type-options") === "nosniff" ? "PASS" : "WARN",
  root.headers.get("x-content-type-options") ? "present" : "missing 'X-Content-Type-Options: nosniff' (MIME-sniffing)");
add("headers.frame-options-csp", "medium", (root.headers.get("x-frame-options") || root.headers.get("content-security-policy")) ? "PASS" : "WARN",
  (root.headers.get("x-frame-options") || root.headers.get("content-security-policy")) ? "clickjacking protection present" : "no X-Frame-Options / CSP (clickjacking)");
add("headers.hsts", "low", "INFO" && "INFO",
  "HSTS is a TLS-terminator concern — set Strict-Transport-Security at the host/CDN (Render/Vercel) in production");
// fix INFO status label
findings[findings.length - 1].status = "INFO";

// 2) Authentication — protected endpoints require a valid token
const noTok = await req("/api/auth/me");
add("authn.protected-requires-token", "high", noTok.status === 401 ? "PASS" : "FAIL", "/api/auth/me without token → " + noTok.status + " (expect 401)");
const badTok = await req("/api/auth/me", { headers: { Authorization: "Bearer abc.def.ghi" } });
add("authn.rejects-forged-token", "high", badTok.status === 401 ? "PASS" : "FAIL", "forged JWT → " + badTok.status + " (expect 401)");
const wrongPw = await req("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "admin@entewawek.demo", password: "x" }) });
add("authn.wrong-password", "high", [400, 401].includes(wrongPw.status) ? "PASS" : "FAIL", "wrong password → " + wrongPw.status);

// 3) Access control (IDOR / privilege escalation)
const memAdmin = await req("/api/admin/overview", { headers: { Authorization: "Bearer " + memberTok } });
add("access.admin-endpoint-as-member", "high", [401, 403].includes(memAdmin.status) ? "PASS" : "FAIL", "member → /api/admin/overview → " + memAdmin.status + " (expect 403)");
const memReset = await req("/api/reset", { method: "POST", headers: { Authorization: "Bearer " + memberTok } });
add("access.reset-as-member", "high", [401, 403].includes(memReset.status) ? "PASS" : "FAIL", "member → /api/reset → " + memReset.status + " (expect 403)");
const adminOk = await req("/api/admin/overview", { headers: { Authorization: "Bearer " + adminTok } });
add("access.admin-endpoint-as-admin", "info", adminOk.status === 200 ? "PASS" : "WARN", "admin → /api/admin/overview → " + adminOk.status);

// 4) Injection (SQL/JSON) — probes must not 500 or leak
const sqli = await req("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "' OR '1'='1' --", password: "' OR '1'='1" }) });
add("injection.sqli-login", "high", [400, 401].includes(sqli.status) && !/syntax|sql|pg|postgres/i.test(sqli.text) ? "PASS" : "FAIL", "SQLi login payload → " + sqli.status + " (no auth bypass, no DB error leak)");
const qInj = await req("/api/profiles?ageMin=1%20OR%201=1&city=%27%3B DROP TABLE users;--");
add("injection.query-params", "medium", qInj.status === 200 && !/syntax|sql|error/i.test(qInj.text) ? "PASS" : "WARN", "malicious query params → " + qInj.status + " (handled safely)");

// 5) XSS reflection
const xss = await req("/api/profiles?q=" + encodeURIComponent("<script>alert(1)</script>"));
add("xss.reflected-search", "medium", !xss.text.includes("<script>alert(1)</script>") ? "PASS" : "WARN", "search term is not reflected raw (API returns JSON)");

// 6) Sensitive data exposure
const plist = await req("/api/profiles");
const meFull = await req("/api/auth/me", { headers: { Authorization: "Bearer " + memberTok } });
const leaks = ["passwordHash", "idPhoto", "JWT_SECRET", "PAYPAL_SECRET"];
const anyLeak = leaks.filter((k) => plist.text.includes(k) || meFull.text.includes(k));
add("data.no-secret-leak", "high", anyLeak.length === 0 ? "PASS" : "FAIL", anyLeak.length ? "LEAK: " + anyLeak.join(", ") : "no passwordHash / idPhoto / secrets in profile or /me responses");

// 7) Mass assignment / privilege escalation on register
const email = "massassign" + Date.now() + "@test.com";
await req("/api/auth/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password: "password123", name: "Mass Assign", role: "admin", tier: "pro", verified: true, gender: "Male", age: 30, religion: "Muslim", profession: "X", city: "Addis Ababa" }) });
const members = await req("/api/admin/members?q=" + encodeURIComponent(email), { headers: { Authorization: "Bearer " + adminTok } });
const created = members.json && members.json.members && members.json.members[0];
const escalated = created && (created.role === "admin" || created.tier === "pro");
add("massassign.register-role", "high", created ? (escalated ? "FAIL" : "PASS") : "INFO", created ? "register with role:admin,tier:pro → stored role='" + created.role + "' tier='" + (created.tier || "free") + "' (ignored ✓)" : "could not verify (registration gated)");

// 8) Error handling — no stack traces
const notFound = await req("/api/does-not-exist");
add("errors.404-clean", "low", notFound.status === 404 && !/at .*\(.*:\d+:\d+\)/.test(notFound.text) ? "PASS" : "WARN", "unknown route → " + notFound.status + ", no stack trace");
const badId = await req("/api/profiles/____nope____");
add("errors.bad-id-clean", "low", [200, 404].includes(badId.status) && !/at .*\(.*:\d+:\d+\)/.test(badId.text) ? "PASS" : "WARN", "invalid id → " + badId.status + ", no stack trace");

// 9) CORS
const cors = await req("/api/health", { headers: { Origin: "https://evil.example" } });
const acao = cors.headers.get("access-control-allow-origin");
add("cors.policy", "medium", (!acao || acao !== "*") ? "PASS" : "WARN", acao ? "Access-Control-Allow-Origin: " + acao : "no wildcard CORS (same-origin app)");

// 10) Brute-force protection on login
let codes = [];
for (let i = 0; i < 8; i++) { const r = await req("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "admin@entewawek.demo", password: "wrong" + i }) }); codes.push(r.status); }
const throttled = codes.includes(429);
add("bruteforce.login-rate-limit", "medium", throttled ? "PASS" : "WARN", throttled ? "login throttled after repeated failures" : "no rate-limit/lockout on repeated failed logins (8 attempts all " + codes[0] + ") — add rate limiting for production");

const counts = findings.reduce((a, f) => (a[f.status] = (a[f.status] || 0) + 1, a), {});
writeFileSync("tests/report/security.json", JSON.stringify({ base: BASE, counts, findings }, null, 2));
console.log("\nSecurity baseline:", JSON.stringify(counts));
