<div align="center">

# Entewawek 💍

**Two families. Two hearts. One future. A matrimonial platform built around family, faith, values and culture.**

![React](https://img.shields.io/badge/React-20232A?style=flat-square&logo=react&logoColor=white) ![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=nodedotjs&logoColor=white) ![Express](https://img.shields.io/badge/Express-000000?style=flat-square&logo=express&logoColor=white) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white)

</div>

---
A modern, animated matrimonial platform that goes beyond simple matchmaking.
Find a compatible match with **preference-based scoring**, chat in **real time**,
build a rich **family profile** with photos and professions, and **connect your
family with other families**.

Now a **full-stack app**: a Node/Express REST API + WebSocket server with photo
uploads and persistent storage, plus an animated vanilla-JS frontend.

## ✨ Features

### 🌍 Bilingual — English & Amharic (አማርኛ)
- One-tap language toggle in the nav; the whole UI switches live and the choice is remembered
- Static text carries `data-en` / `data-am`; dynamic content uses a `t(en, am)` helper (`js/i18n.js`)

### 📝 Step-by-step marriage-seeker wizard
- A comprehensive, schema-driven intake form modelled on the Salam Mosque paper form
  (`js/formschema.js`), presented as a **12-step wizard** — one small section at a time
  with Back/Next, a progress bar, clickable step dots, per-step validation and a
  **draft autosave** so you can resume later
- Sections: account, personal, ID & address, physical, religious background, health,
  academic, work, guarantor & contacts, and desired-partner preferences (which auto-seed
  your match preferences)
- All answers are stored on your profile and shown, grouped and translated, on the profile card

### 🧭 Multi-page app (SPA)
- Hash-routed views (Home, Matches, My Match, My Family, Connections, Sign In, Create)
  rather than one long scroll — each nav link opens its own page
- **Centered nav links**, brand left, and on the right a borderless single-letter
  language toggle (አ / A) and a profile icon that opens a login page; once signed in it
  becomes an animated avatar dropdown menu
- **Falling-hearts** animation and a slow zoom background on the hero; full-width layout
- Unique touches: **Surprise me** random-match button, wizard draft resume, progress meter

### Accounts & profiles
- **Sign up / sign in** with hashed passwords (bcrypt) and JWT sessions
- **Photo upload** for your profile and for each family member (stored server-side)
- Verified badges, avatar accents, rich bios

### 🔎 Advanced search & filters
- Free-text search across name, city, profession, community and bio
- Filter by **gender, profession, city, community, age range** and **verified-only**
- Sort by recency, age (asc/desc) or name

### 🎯 My Match (compatibility)
- Set **partner preferences** — age range, gender, cities, communities, professions
- Get a ranked list with a **compatibility score (0–100%)** and the **reasons** for each match
- Scoring weighs each dimension you care about and normalises across them
  (see `server/match.js`)

### 💬 Real-time chat
- Message any profile; delivery is **instant over WebSocket**
- **Typing indicators**, **online/offline presence** dots and **read receipts ("Seen")**
- Conversation list, unread badges, "Express Interest" drops a message in the thread
- Falls back gracefully and persists all messages on the server

### 👤 Manage your profile
- **Edit** your name, age, photo, profession, city, community, bio and avatar accent anytime
- **Delete** your profile — permanently removes your account, family, connections and messages
- **Interests received**: see everyone who has expressed interest in you, with a live badge

### 👪 My Family
- Add members with **relation, age, profession, company, city, contact, notes & photo**
- Animated member cards; remove members anytime

### 🔗 Family Connections
- Link your household with **other families** (relatives, friends, in-laws, community, business…)
- Animated **connection-web graph** with your family at the centre

### Experience
- Scroll-reveal animations, count-up stats, hover micro-interactions, toasts
- Fully **responsive** with a mobile nav; **respects `prefers-reduced-motion`**

## 🚀 Getting started

```bash
npm install
npm start           # starts the server on http://localhost:3000
# open http://localhost:3000 in your browser
```

Development with auto-reload:

```bash
npm run dev
```

### Demo accounts
The database is seeded on first run. Log in with any seeded member:

| Email                        | Password      |
| ---------------------------- | ------------- |
| `ananya@entewawek.demo`    | `password123` |
| `rohan@entewawek.demo`     | `password123` |
| `fatima@entewawek.demo`    | `password123` |

(Every seeded member uses `password123`. Ananya has a pre-built family,
connections and match preferences.) Open two browsers and log in as two
different members to see chat in real time.

## ☁️ Deploying to Vercel

The repo is Vercel-ready. The Express API is exposed as a serverless function via
`api/index.js`, and `vercel.json` rewrites `/api/*` and `/uploads/*` to it; static
files are served from the repo root. Import the repo in Vercel — no build command
needed.

### Recommended: Neon (serverless Postgres, relational)

For a production-grade **relational** database, use [Neon](https://neon.tech)
(free tier). The app stores each collection in its own Postgres table — a
`row_id` key, the record `id`, the full record as `jsonb` (`doc`), and indexed
columns **generated** from the document (e.g. `users.email`, `users.religion`,
`choices.matchmaker_id`) so you can query and report with plain SQL.

1. Create a Neon project and copy its connection string
   (`postgresql://…@…neon.tech/neondb?sslmode=require`).
2. Set it as `DATABASE_URL` in your host's environment
   (`NEON_DATABASE_URL` or `POSTGRES_URL` are also accepted).
3. Deploy. On first start the app creates the tables and seeds them; after that
   every write persists to Postgres, and only the tables that changed are
   rewritten on each flush.

> **Deploying on Vercel?** Use the built-in **Neon (Postgres) integration**
> (Project → Storage → Create Database → Neon) — it provisions the database and
> sets `DATABASE_URL` for you automatically. Full step-by-step in
> [`DEPLOY.md`](DEPLOY.md).

The `pg` driver is already a dependency — no extra install. TLS is enabled
automatically for remote hosts (set `PGSSL=disable` for a local, non-TLS
Postgres).

### Alternative: Upstash Redis / Vercel KV (blob store)

If you'd rather not run Postgres, the app can keep the whole database as one
JSON blob in a free Redis store — the easiest path on Vercel:

1. In your Vercel project → **Storage → Create Database → Upstash Redis** (free tier).
2. Connect it to the project. Vercel injects `KV_REST_API_URL` and
   `KV_REST_API_TOKEN` automatically (Upstash's own `UPSTASH_REDIS_REST_URL` /
   `UPSTASH_REDIS_REST_TOKEN` also work).
3. Redeploy. The app detects the vars and stores the whole database blob in Redis;
   registrations, interests, notifications and connections now persist.

Without those vars, the app falls back to an **ephemeral `/tmp` file** — demo
accounts are re-seeded on cold start (so you can still sign in and browse), but
new data isn't durable.

Also set a fixed `JWT_SECRET` env var (any long random string) so sessions stay
valid across deployments.

**Smart matching & chat openers are free.** The "✨ Match insight" button and
the chat icebreaker suggestions run on a built-in engine on your own server —
no external AI API, no API keys, no per-request cost. Nothing to configure.

Other serverless notes:
- **Real-time chat (WebSocket) does not run on Vercel serverless.** Messaging and
  notifications still work over REST (the app polls every ~20s); live typing/
  presence need a long-running host.

## 🚂 Deploying to Railway (recommended for production)

Railway runs the **full server** (frontend + API + **WebSocket** + persistence)
as one long-running Node process — so real-time chat works. Config is included
(`railway.json`, `Procfile`, health check at `/api/health`).

1. Create a new Railway project from this repo. Railway auto-detects Node and
   runs `npm start`.
2. Add env vars in **Variables**:
   - `JWT_SECRET` — any long random string.
   - For durable data, set `DATABASE_URL` to a **Neon** (or any Postgres)
     connection string — recommended — **or** set `UPSTASH_REDIS_REST_URL` /
     `UPSTASH_REDIS_REST_TOKEN` for the Redis blob store. Without either the app
     uses a local file that resets on redeploy.
3. Deploy. Railway assigns a URL; the app serves the site and API from it.

The app binds to `process.env.PORT` (Railway sets it) on all interfaces.

## ⚛️ React front-end (`/app`)

The UI is being migrated to a **Vite + React** single-page app that talks to
the same Express REST API. It lives in [`client/`](client/) and is served at
**`/app`** (the classic vanilla site remains the default at `/`, so nothing
breaks during the migration).

```bash
npm run client:build   # installs client deps and builds to client/dist
npm start              # Express serves the build at /app
```

For local UI development with hot-reload, run the Vite dev server (it proxies
`/api` and `/uploads` to Express on :4000):

```bash
cd client && npm run dev   # http://localhost:5173/app/
```

The build output (`client/dist`) is committed so hosts that only run
`npm start` still serve `/app` without a build step; run `npm run build` to
refresh it. Routing uses hash URLs (`/app/#/matches`), so no server rewrite
rules are required.

## 🗂️ Project structure

```
Matrimonial-Website/
├── index.html            # Markup & sections
├── css/styles.css        # Design system, layout & animations
├── js/
│   ├── data.js           # Shared constants & UI helpers
│   ├── api.js            # REST client + WebSocket manager
│   └── app.js            # Rendering, auth, search, chat & interactions
├── server/
│   ├── server.js         # Express REST API + WebSocket + uploads
│   ├── db.js             # JSON-file persistence (+ seed data)
│   ├── match.js          # Compatibility scoring engine
│   ├── data/             # db.json is created here at runtime (gitignored)
│   └── uploads/          # Uploaded photos (gitignored)
├── package.json
└── README.md
```

## 🔌 API overview

| Method | Endpoint                    | Purpose                                  |
| ------ | --------------------------- | ---------------------------------------- |
| POST   | `/api/auth/register`        | Create account + profile                 |
| POST   | `/api/auth/login`           | Log in, returns JWT                       |
| GET/PATCH/DELETE | `/api/auth/me`    | Read / edit / delete your account        |
| GET    | `/api/profiles`             | Search/filter/sort profiles + facets     |
| GET    | `/api/profiles/:id`         | Full profile with family & connections   |
| GET    | `/api/matches`              | Ranked compatibility matches             |
| GET/PUT| `/api/preferences`          | Read / update partner preferences        |
| POST   | `/api/shortlist/:id`        | Toggle shortlist                         |
| POST   | `/api/interest/:id`         | Express interest                         |
| GET    | `/api/interests/received`   | Who has expressed interest in you        |
| GET    | `/api/presence`             | Currently-online user ids                |
| CRUD   | `/api/family`               | Manage family members                    |
| CRUD   | `/api/connections`          | Manage family connections                |
| GET    | `/api/conversations`        | Conversation list with unread counts     |
| GET/POST | `/api/messages/:userId`   | Read / send messages                     |
| POST   | `/api/upload`               | Upload a photo (multipart)               |
| WS     | `/ws`                       | Real-time messages, typing, presence, receipts |

## 🧰 Tech
**Backend:** Node.js, Express, `ws` (WebSocket), `bcryptjs`, `jsonwebtoken`, `multer`.
Persistence is a small JSON-file store (`server/db.js`) with atomic writes —
swappable for SQL/Mongo behind the same interface.

**Frontend:** Plain HTML, CSS and vanilla JavaScript — no framework, no build step.

---
Made with ❤️ for families everywhere.

---

## 👩‍💻 Author

**Riham Awol**: Full-Stack Developer

[![GitHub](https://img.shields.io/badge/GitHub-Riham--Awol-181717?style=flat-square&logo=github)](https://github.com/Riham-Awol) [![Portfolio](https://img.shields.io/badge/Portfolio-Visit-E11D48?style=flat-square&logo=googlechrome&logoColor=white)](https://portfolio-psi-five-pybfliaesh.vercel.app)
