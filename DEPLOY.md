# Deploying Family on Vercel with Neon Postgres

The React app is the site (served at `/`), and the Express API runs as a Vercel
serverless function (`api/index.js`). Data lives in **Neon** (serverless
Postgres). These steps take you from repo → live site.

## 1. Import the repo into Vercel

1. Go to **vercel.com → Add New… → Project** and import
   `Riham-Awol/Matrimonial-Website`.
2. Framework preset: **Other** (leave it). The build is already configured in
   [`vercel.json`](vercel.json):
   - **Build command:** `cd client && npm install && npm run build`
   - **Output directory:** `client/dist` (the React build)
   - `/api/*` and `/uploads/*` are routed to the serverless function.
3. Don't deploy yet — add the database and env vars first (next steps).

## 2. Add the Neon database (the integration you were pointed to)

1. In your Vercel project → **Storage → Create Database → Neon (Postgres)**.
2. Follow the prompts to create a new Neon project/database and **connect it to
   this Vercel project**.
3. Vercel injects the connection string as environment variables automatically
   — including **`DATABASE_URL`** (the pooled connection). That's the one the app
   uses; no manual copying needed.

The app reads `DATABASE_URL` (falling back to `NEON_DATABASE_URL` /
`POSTGRES_URL`). On first request it **creates all the tables and seeds them**
automatically — nothing to run by hand. TLS is enabled automatically for Neon.

## 3. Add the other environment variables

In **Project → Settings → Environment Variables**:

| Variable | Value | Needed for |
|----------|-------|------------|
| `JWT_SECRET` | any long random string | keeps logins valid across deploys |
| `PAYPAL_CLIENT_ID` | your PayPal REST app client id | real payments (optional) |
| `PAYPAL_SECRET` | your PayPal REST app secret | real payments (optional) |
| `PAYPAL_ENV` | `sandbox` or `live` | which PayPal environment |

`DATABASE_URL` is already set by the Neon integration — leave it alone.

If you skip the PayPal vars the app runs in **demo mode** (plans/course activate
without charging), which is fine for testing.

## 4. Deploy

Hit **Deploy**. Vercel builds the React app and serves it at your project URL;
the homepage is the React site. Sign in with a demo account
(`admin@entewawek.demo` / `password123`) to confirm everything works.

Redeploys happen automatically on every push to `main`.

## Notes & limits on Vercel

- **Real-time chat (WebSocket) does not run on Vercel serverless.** The mediated
  flow doesn't use the open member chat anyway; the couple ↔ matchmaker course
  chat works over REST polling.
- **Uploaded photos** are written to `/tmp` on Vercel, which is ephemeral (they
  can disappear on a cold start). For durable photo storage use a blob store, or
  host on a long-running platform (below).
- The old vanilla site is still available at **`/classic`** for reference.

## Recommended (free + durable): Render free web service + Neon free DB

The app is a single Express server that serves the React build, the API, the
WebSocket chat and uploads from **one origin**, so hosting it whole on one
long-running platform keeps every feature working with no CORS and no split
API URL. Run it on **Render's free tier** and keep the data in **Neon's free
tier** — Neon's free database is durable (Render's free Postgres is deleted
after ~90 days, so it isn't production-safe).

### Step 1 — Create the free Neon database (directly, not via Vercel)

1. Go to **neon.tech** and sign up (Google / GitHub / email). *Do not use the
   Vercel integration — that "create via Vercel" prompt only appears inside
   Vercel's dashboard and isn't needed here.*
2. **Create a project** (any name, closest region). Neon shows a
   **connection string** — copy the **Pooled** one. It looks like:
   `postgresql://user:pass@ep-xxxx-pooler.<region>.aws.neon.tech/neondb?sslmode=require`

### Step 2 — Deploy on Render (free)

**One-click (blueprint):**
1. **render.com → New → Blueprint → pick this repo.** Render reads
   [`render.yaml`](render.yaml).
2. When prompted, paste the Neon string as **`DATABASE_URL`**. `JWT_SECRET` is
   generated automatically.
3. **Apply.** First deploy runs `npm install && npm run build` then `npm start`;
   the app auto-creates and seeds the Postgres tables on first request.

**Or manual:** New → **Web Service** → this repo → Runtime **Node**, Build
`npm install && npm run build`, Start `npm start`, Health check `/api/health`.
Add env vars `DATABASE_URL` (the Neon string) and `JWT_SECRET` (any long random
string).

### Step 3 — Verify

Open the service URL — the React site is at `/`. Sign in with
`admin@entewawek.demo` / `password123`.

### Free-tier reality check (and cheap fixes)

Everything works on free, with two limits to know for production:

- **The web service sleeps after ~15 min idle** (~30–50 s cold start on the
  next visit). Keep it awake for free with an uptime pinger (e.g.
  UptimeRobot) hitting `/api/health` every few minutes, or upgrade to Render
  **Starter ($7/mo)** to remove sleep entirely.
- **Uploaded photos need durable storage** on the free tier (the local disk is
  wiped on redeploy/restart). The database (Neon) is durable, but files are not.
  Fix it for free with **Cloudinary** (see next section). Text data — accounts,
  matches, appointments, courses — persists in Neon regardless.

### Durable photo uploads (free, via Cloudinary)

The app stores uploaded images on **Cloudinary** when configured, and falls back
to local disk otherwise — no code changes needed.

1. Sign up free at **cloudinary.com**.
2. On your Cloudinary **Dashboard**, copy the **API environment variable** — it
   looks like `cloudinary://<api_key>:<api_secret>@<cloud_name>`.
3. In Render → your service → **Environment**, add:
   `CLOUDINARY_URL` = that value.
4. Redeploy. On boot the log shows `Uploads: Cloudinary (<cloud_name>)`, and
   every uploaded photo is stored on Cloudinary's CDN and survives restarts.

(No `CLOUDINARY_URL` → the app just uses local disk, fine for local dev.)

For real payments, also set `PAYPAL_CLIENT_ID`, `PAYPAL_SECRET`, `PAYPAL_ENV`
(`live`). Without them the app runs in demo mode.

### Email verification (Brevo — free, 300 emails/day)

Sign-up verification codes are emailed via Brevo. There are two ways to
connect it — **the HTTP API is strongly recommended on Render** because free
hosts frequently throttle or block outbound SMTP (port 587), which shows up as
intermittent `Connection timeout` / `502` errors when sending. The API path
goes over normal HTTPS (443) and is not affected.

Common to both: create a free account at **brevo.com** and **verify a sender**
(Senders, Domains & Dedicated IPs → **Senders** → add your from-address and
click the confirmation link Brevo emails you; for best deliverability
authenticate a domain instead).

#### Recommended: Brevo HTTP API

1. In Brevo, go to **SMTP & API → API Keys → Generate a new API key** (it
   starts with `xkeysib-`).
2. In Render → your service → **Environment**, add:

   | Variable | Value |
   |----------|-------|
   | `BREVO_API_KEY` | the `xkeysib-…` API key |
   | `SMTP_FROM` | `Family <your-verified-sender@example.com>` |

   **`SMTP_FROM` must be a Brevo-verified sender.** No `SMTP_HOST`/`SMTP_USER`/
   `SMTP_PASS` are needed for this path.
3. Redeploy. The startup log prints `Email: configured via Brevo API`.

#### Alternative: Brevo SMTP

1. **SMTP & API → SMTP** tab → note the *server* (`smtp-relay.brevo.com`),
   *port* (`587`) and *login*, then **Generate a new SMTP key** for the password.
2. In Render → your service → **Environment**, add:

   | Variable | Value |
   |----------|-------|
   | `SMTP_HOST` | `smtp-relay.brevo.com` |
   | `SMTP_PORT` | `587` |
   | `SMTP_SECURE` | `false` |
   | `SMTP_USER` | your Brevo SMTP login (e.g. `8xxxxx@smtp-brevo.com`) |
   | `SMTP_PASS` | the generated SMTP key |
   | `SMTP_FROM` | `Family <your-verified-sender@example.com>` |

   **`SMTP_FROM` must be a Brevo-verified sender**, not the SMTP login.
3. Redeploy. The startup log prints `Email: configured via SMTP`. Register a
   test account to confirm the code arrives.

If `BREVO_API_KEY` is set, it takes priority over the SMTP variables.

**Railway** works the same way if you prefer it (config in `railway.json` /
`Procfile`): set `DATABASE_URL` + `JWT_SECRET`, build `npm run build`, start
`npm start` — but Railway's free usage is a one-time credit, so Render's free
tier is the better always-free choice.
