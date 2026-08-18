# Test suites

Run against a live server (default `http://127.0.0.1:4500`; override with `BASE_URL`).

| Suite | Tool | Command |
|-------|------|---------|
| API smoke + authz | Newman (Postman) | `newman run tests/api.postman_collection.json` |
| Load | k6 | `k6 run tests/load.k6.js` |
| End-to-end (browser) | Playwright | `node tests/e2e.playwright.mjs` |
| Security baseline (ZAP-style) | Node (fetch) | `node tests/security.scan.mjs` |

JSON results are written to `tests/report/`.

**Playwright** resolves the `playwright` package from `node_modules` (so
`npm install playwright && npx playwright install chromium` first). To reuse a
pre-installed browser, set `PLAYWRIGHT_EXECUTABLE=/path/to/chromium`.

## CI

`.github/workflows/ci.yml` runs on every push/PR to `main`: it spins up a
PostgreSQL service, builds the client, then runs Newman + Playwright + the
security baseline as a **blocking gate**, with k6 (load) and a **real OWASP ZAP
baseline** as informational (non-blocking) jobs. Reports upload as a build
artifact.
