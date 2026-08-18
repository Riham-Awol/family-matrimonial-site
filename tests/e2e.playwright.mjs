import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
// In CI, Playwright's bundled Chromium is used. Locally you can point at a
// pre-installed browser with PLAYWRIGHT_EXECUTABLE=/path/to/chromium.

const BASE = (process.env.BASE_URL || "http://127.0.0.1:4500") + "/#";
const results = [];
const consoleErrors = [];
const t = (name, cond) => { results.push({ name, pass: !!cond }); console.log((cond ? "  ✓ " : "  ✗ ") + name); };

const b = await chromium.launch(process.env.PLAYWRIGHT_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE } : {});
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
ctx.on("page", (p) => {
  p.on("pageerror", (e) => consoleErrors.push("pageerror: " + e.message));
  p.on("console", (m) => { if (m.type() === "error") consoleErrors.push("console: " + m.text()); });
});
const pg = await ctx.newPage();
const go = async (route) => { await pg.goto(BASE + route, { waitUntil: "networkidle" }); await pg.waitForTimeout(500); };
async function login(email) {
  await go("/signin");
  await pg.fill("#lgEmail", email); await pg.fill("#lgPassword", "password123");
  await pg.click("button[type=submit].btn--full"); await pg.waitForTimeout(1500);
}

console.log("GUEST");
await pg.goto(BASE + "/", { waitUntil: "networkidle" }); await pg.waitForTimeout(1200);
t("home hero renders", await pg.locator(".hero__title").count() === 1);
t("globe animates (svg polylines)", await pg.locator("#globe svg polyline").count() > 5);
t("hero stat counter ran", /\d/.test(await pg.locator(".stat__num").first().innerText()));
await go("/about"); t("about page", await pg.locator(".about-stats").count() === 1);
await go("/services"); t("services (3 cards)", await pg.locator(".svc").count() === 3);
await go("/pricing"); t("pricing (3 plans)", await pg.locator(".plan").count() === 3);
await go("/contact"); t("contact form", await pg.locator(".contact__form").count() === 1);
// language toggle
await pg.click("#langToggle"); await pg.waitForTimeout(300);
t("language toggle → Amharic", (await pg.locator(".brand__name").first().innerText()).includes("ቤ"));
await pg.click("#langToggle"); await pg.waitForTimeout(300);

console.log("MEMBER (ananya, premium bride)");
await login("ananya@entewawek.demo");
t("redirects to matches after login", pg.url().includes("/matches"));
t("user menu shows first name", (await pg.locator("#userMenuBtn").innerText()).includes("Ananya"));
await go("/matches"); t("browse shows profile cards", await pg.locator("#profilesGrid .pcard").count() >= 1);
t("committed member hidden (no Zayd)", !(await pg.locator("#profilesGrid").innerText()).includes("Zayd"));
await go("/mymatch"); t("my match grid", await pg.locator("#matchGrid .pcard").count() >= 1);
await go("/family"); t("family members render", await pg.locator(".member").count() >= 1);
t("family tree renders", await pg.locator(".ttree").count() === 1);
await go("/connections"); t("connections families", await pg.locator(".fam-card").count() >= 1);
await go("/requests"); t("requests sections", await pg.locator(".conn2__section").count() === 2);
await go("/likes"); t("who-likes-you populated (premium)", await pg.locator(".pcard").count() >= 1);
await go("/visitors"); t("who-viewed-me populated", await pg.locator(".pcard").count() >= 1);
await go("/appointments"); t("appointments/course view", await pg.locator(".appt, .course, .empty").count() >= 1);
await go("/account"); t("account form", await pg.locator(".account-wrap form").count() === 1);
t("ID-verification box present", await pg.locator("#verifyBox").count() === 1);
// open a profile modal + shortlist toggle
await go("/matches");
await pg.locator("#profilesGrid .pcard .view-btn").first().click(); await pg.waitForTimeout(700);
t("profile modal opens", await pg.locator("#profileModal .mp__body").count() === 1);
t("modal has actions", await pg.locator("#mpActions").count() === 1);
await pg.keyboard.press("Escape"); await pg.waitForTimeout(300);
// shortlist heart
const heart = pg.locator("#profilesGrid .pcard .heart-btn").first();
await heart.click(); await pg.waitForTimeout(600);
t("shortlist toggle works (no crash)", await pg.locator("#toast").count() === 1);

console.log("MATCHMAKER");
const pg2 = await ctx.newPage();
await pg2.goto(BASE + "/signin", { waitUntil: "networkidle" }); await pg2.waitForTimeout(400);
await pg2.fill("#lgEmail", "matchmaker.muslim@entewawek.demo"); await pg2.fill("#lgPassword", "password123");
await pg2.click("button[type=submit].btn--full"); await pg2.waitForTimeout(1500);
t("matchmaker lands on dashboard", pg2.url().includes("/matchmaker"));
t("scheduler present", await pg2.locator(".sched").count() === 1);
t("assigned couple card", await pg2.locator("#mmList .mm__card").count() >= 1);

console.log("ADMIN");
const pg3 = await ctx.newPage();
await pg3.goto(BASE + "/signin", { waitUntil: "networkidle" }); await pg3.waitForTimeout(400);
await pg3.fill("#lgEmail", "admin@entewawek.demo"); await pg3.fill("#lgPassword", "password123");
await pg3.click("button[type=submit].btn--full"); await pg3.waitForTimeout(1500);
t("admin lands on dashboard", pg3.url().includes("/admin"));
t("overview stat tiles (8)", await pg3.locator(".admin-stat").count() === 8);
await pg3.locator(".admin-side__link", { hasText: "Couples" }).click(); await pg3.waitForTimeout(500);
t("couples list", await pg3.locator("#adminCouples .admin-couple").count() >= 1);
await pg3.locator(".admin-side__link", { hasText: "Members" }).click(); await pg3.waitForTimeout(500);
t("members list", await pg3.locator("#adminMemList .admin-row").count() >= 1);

t("no console/page errors during E2E", consoleErrors.length === 0);
if (consoleErrors.length) console.log("  errors:", consoleErrors.slice(0, 8));

await b.close();
const passed = results.filter((r) => r.pass).length;
const summary = { total: results.length, passed, failed: results.length - passed, consoleErrors, results };
writeFileSync("tests/report/playwright.json", JSON.stringify(summary, null, 2));
console.log(`\nPlaywright: ${passed}/${results.length} passed, ${summary.failed} failed`);
process.exit(summary.failed ? 1 : 0);
