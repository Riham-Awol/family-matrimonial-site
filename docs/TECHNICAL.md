# Entewawek — Technical Documentation

**Version 1.0 · 2026-08-07**

This document describes the architecture, technology, data model, API surface,
algorithms, security model and operations of the Entewawek platform.

---

## 1. System architecture

Entewawek is a **single-origin full-stack application**. One Node.js process
serves three things from the same host:

1. **Static frontend** — HTML, CSS and vanilla JS (no build step).
2. **REST API** — JSON over HTTP under `/api/*`.
3. **WebSocket hub** — real-time chat, typing, presence and read receipts on `/ws`.

```
                      ┌─────────────────────────────────────────────┐
                      │                 Browser (SPA)               │
                      │  index.html · css/styles.css · js/*.js      │
                      │  hash router · i18n (EN/AM) · WebSocket mgr │
                      └───────────────┬───────────────┬─────────────┘
                            REST /api │               │ WS /ws
                                      ▼               ▼
                      ┌─────────────────────────────────────────────┐
                      │            Node.js / Express server         │
                      │  auth (JWT) · routes · match engine · ai    │
                      │  WebSocketServer · multer uploads           │
                      └───────────────┬─────────────────────────────┘
                                      │ ensureLoaded / flush
                                      ▼
                      ┌─────────────────────────────────────────────┐
                      │              Persistence (db.js)            │
                      │      Upstash Redis blob   OR   JSON file     │
                      └─────────────────────────────────────────────┘
```

**Request lifecycle (Redis mode):** middleware calls `db.ensureLoaded()` to
pull the whole database blob into memory before the route runs; routes operate
synchronously on `db.data`; a post-handler `db.flush()` persists if anything
changed. In file mode, writes are synchronous and durable immediately.

---

## 2. Technology stack

| Layer | Technology |
| ----- | ---------- |
| Runtime | Node.js 18+ |
| Web framework | Express 4 |
| Real-time | `ws` (WebSocket) on path `/ws` |
| Auth | `jsonwebtoken` (JWT, 7-day expiry), `bcryptjs` (password hashing) |
| Uploads | `multer` (disk storage, images only, 4 MB cap) |
| Persistence | Upstash Redis (`@upstash/redis`) **or** local JSON file |
| Matching / suggestions | Custom on-server engine (`server/match.js`, `server/ai.js`) — no external AI |
| Payments (optional) | PayPal REST (sandbox or live) |
| Frontend | Plain HTML5, CSS3, vanilla ES (no framework, no bundler) |
| i18n | `data-en` / `data-am` attributes + `t(en, am)` helper |

**Runtime dependencies** (`package.json`): `@upstash/redis`, `bcryptjs`,
`express`, `jsonwebtoken`, `multer`, `ws`.

---

## 3. Repository layout

```
Matrimonial-Website/
├── index.html            # SPA markup: all views/sections + templates
├── css/styles.css         # Design system, layout, animations (versioned)
├── js/
│   ├── data.js            # Shared constants & UI helpers
│   ├── i18n.js            # Language toggle + t() helper
│   ├── countries.js       # Country/city reference data
│   ├── formschema.js      # Wizard field schema
│   ├── api.js             # REST client + WebSocket manager (Socket)
│   └── app.js             # Views, routing, rendering, all interactions
├── server/
│   ├── server.js          # Express app: REST API + WebSocket + uploads
│   ├── db.js              # Persistence (Redis blob or JSON file) + seed
│   ├── match.js           # Compatibility scoring engine
│   ├── ai.js              # On-server "smart" insight + icebreakers (free)
│   ├── data/              # db.json created here at runtime (gitignored)
│   └── uploads/           # Uploaded photos (gitignored)
├── api/index.js           # Vercel serverless entry (wraps the Express app)
├── vercel.json            # Vercel rewrites for /api and /uploads
├── railway.json, Procfile # Railway config (full server + WebSocket)
├── docs/                  # This documentation set
├── package.json
└── README.md
```

---

## 4. Frontend design

- **Single-page application** built as one IIFE in `js/app.js`. Views are
  `<section class="view" id="view-*">` blocks toggled by a hash router
  (`showView(name)`), with a whitelist (`VIEWS`) and auth-gated views
  (`GATED`).
- **Internationalisation:** static text carries `data-en` / `data-am`;
  `Lang.apply(root)` swaps text on toggle; dynamic strings use `t(en, am)`.
  The choice is stored in `localStorage`.
- **API client (`js/api.js`):** thin `fetch` wrapper that attaches the JWT
  (`Authorization: Bearer …`, token in `localStorage` under `fk_token`) and a
  `Socket` manager that authenticates the WebSocket and dispatches events by
  `type` (`message`, `pollupdate`, `typing`, `presence`, `read`, …).
- **Cache-busting:** `index.html` links assets with a `?v=N` query string and
  is served `Cache-Control: no-cache`, so a new deploy is picked up after one
  reload without stale-JS problems.

---

## 5. Data model

State is a single JSON document with these collections (`server/db.js`):

| Collection | Purpose | Key fields |
| ---------- | ------- | ---------- |
| `users` | Accounts + profiles | `id`, `email`, `passwordHash`, `name`, `gender`, `age`, `profession`, `city`, `country`, `community`, `about`, `photo`, `color`, `verified`, `plan` (`free`\|`premium`), `boostedUntil`, `details{}`, `createdAt` |
| `familyMembers` | A member's household | `id`, `userId`, `name`, `relation`, `age`, `profession`, `company`, `city`, `contact`, `notes`, `photo`, `color`, `createdAt` |
| `connections` | (Legacy/aux connection records) | `id`, participants, status |
| `familyLinks` | Family-to-family links | `id`, `fromId`, `toId`, `status` (`pending`\|`connected`) |
| `messages` | Chat messages | `id`, `fromId`, `toId`, `body`, `system`, `read`, `createdAt`, optional `poll{}` |
| `interests` | Love interests | `id`, `fromId`, `toId`, `status` (`pending`\|`accepted`\|`declined`), `createdAt`, `decidedAt` |
| `shortlists` | Favourites | `userId`, `targetId` |
| `preferences` | Partner preferences | `userId`, `ageMin`, `ageMax`, `gender`, `cities[]`, `communities[]`, `professions[]`, `updatedAt` |
| `notifications` | Bell feed | `id`, `userId`, `type`, `fromId`, `read`, `createdAt`, `meta{}` |
| `profileViews` | Visit log | `id`, `viewerId`, `ownerId`, `at`, `seenByOwner` |

**Poll object** (embedded on a message): `{ prompt, options[2], senderChoice, responderChoice }`.

**IDs** are URL-safe random strings (`crypto.randomBytes(9).base64url`).
**Timestamps** are ISO-8601 strings.

### 5.1 Privacy rule
`canSeeDetails(viewer, target)` returns true when `viewer === target`, **or**
an interest between the two has status `accepted` **in either direction**.
Only then are `details`, `photos` and `family` included in the profile
response. This makes acceptance a mutual unlock.

---

## 6. Compatibility & suggestion engines (on-server, free)

### 6.1 Match scoring — `server/match.js`
`rankMatches(me, prefs, candidates)` scores each candidate 0–100 and sorts
descending. Weighted dimensions (only those with a stated preference count,
normalised across whatever is in play):

| Dimension | Weight | Logic |
| --------- | ------ | ----- |
| Gender | 26 | Exact match to preferred gender. |
| Age | 22 | Full inside the band; linear falloff over 6 years outside. |
| City | 16 | Keyword overlap with preferred cities. |
| Community | 18 | Keyword overlap with preferred communities. |
| Profession | 18 | Keyword overlap with preferred professions. |

Plus small affinity bonuses (same city as the seeker +4, shared community +4,
verified +3). With no preferences set, the score falls back to a neutral
baseline plus bonuses. Each match returns up to four human-readable reasons.

The `/api/matches` route additionally filters to the **opposite gender** and
orders results **matched → boosted → score**.

### 6.2 Smart insight & icebreakers — `server/ai.js`
A dependency-free heuristic engine (no API keys, no network, no cost):
- `analyzeCompatibility(me, target)` → `{ score, headline, shared[],
  considerations[], icebreaker, source: "local" }` by tokenising bios/values,
  comparing city/country/community/profession/age and verification.
- `suggestIcebreakers(me, target)` → up to three tailored chat openers built
  from the target's profession, interests and city.

### 6.3 Match of the Day — `/api/match-of-the-day`
From the member's opposite-gender ranked candidates (excluding already-matched
people), a **deterministic** index is derived from `hash(YYYY-MM-DD + userId)`
over the top 8. The pick is therefore stable for the whole (UTC) day and
rotates at midnight. The response also returns `resetAt` (next UTC midnight)
for the countdown.

---

## 7. API reference

Base path `/api`. Auth column: **No** = public, **Yes** = requires
`Authorization: Bearer <JWT>`, **Opt** = optional (richer response when
signed in). Unless noted, request/response bodies are JSON.

### 7.1 Auth & account
| Method | Path | Auth | Purpose |
| ------ | ---- | ---- | ------- |
| POST | `/auth/register` | No | Create account (unverified) + email a 6-digit code; returns `{ requiresVerification }`. |
| POST | `/auth/login` | No | Log in; verified users get a JWT, unverified get `{ requiresVerification }` + a fresh code. |
| POST | `/auth/verify-email` | No | Confirm the code → marks verified and returns JWT + user. |
| POST | `/auth/resend-code` | No | Resend a fresh verification code. |
| GET | `/auth/me` | Yes | Current member's full self record. |
| PATCH | `/auth/me` | Yes | Update own account/profile fields. |
| DELETE | `/auth/me` | Yes | Permanently delete account (cascades). |
| POST | `/verify` | Yes | Self-service verification → sets `verified`. |
| POST | `/upload` | Opt | Upload an image (multipart `photo`, ≤ 4 MB); returns URL. |
| GET | `/health` | No | Liveness + store connectivity. |

### 7.2 Profiles, matches & preferences
| Method | Path | Auth | Purpose |
| ------ | ---- | ---- | ------- |
| GET | `/profiles` | Opt | Search/filter/sort profile cards + facets. |
| GET | `/profiles/:id` | Opt | One profile; detail/photos/family only if unlocked. |
| GET | `/preferences` | Yes | Read partner preferences. |
| PUT | `/preferences` | Yes | Update partner preferences. |
| GET | `/matches` | Yes | Ranked opposite-gender matches (matched → boosted → score). |
| GET | `/match-of-the-day` | Yes | Daily deterministic pick + `resetAt`. |
| POST | `/ai/compatibility/:id` | Yes | Smart insight between me and target. |
| POST | `/ai/icebreakers/:id` | Yes | Suggested chat openers for target. |
| GET | `/stats/locations` | No | Aggregate location stats (globe/among facets). |

### 7.3 Interests, shortlist & requests
| Method | Path | Auth | Purpose |
| ------ | ---- | ---- | ------- |
| GET | `/shortlist` | Yes | My favourites. |
| POST | `/shortlist/:id` | Yes | Toggle a favourite. |
| POST | `/interest/:id` | Yes | Express interest in a member. |
| POST | `/interest/:id/accept` | Yes | Accept an interest (mutual unlock). |
| POST | `/interest/:id/decline` | Yes | Decline an interest. |
| GET | `/interests/received` | Yes | Who expressed interest in me (Premium reveals detail). |
| GET | `/interests/sent` | Yes | Interests I sent (accepted / pending / declined). |
| GET | `/requests` | Yes | Unified pending inbox: love + family requests + count. |

### 7.4 Family & connections
| Method | Path | Auth | Purpose |
| ------ | ---- | ---- | ------- |
| GET | `/family` | Yes | My family members. |
| POST | `/family` | Yes | Add a family member. |
| DELETE | `/family/:id` | Yes | Remove a family member. |
| GET | `/connections` | Yes | My family links (incoming/outgoing/connected). |
| POST | `/connections/request/:userId` | Yes | Send a family-connection request. |
| POST | `/connections/accept/:userId` | Yes | Accept a family-connection request. |
| POST | `/connections/decline/:userId` | Yes | Decline a family-connection request. |
| GET | `/connections/:userId/family` | Yes | View a connected member's family. |

### 7.5 Messaging & polls
| Method | Path | Auth | Purpose |
| ------ | ---- | ---- | ------- |
| GET | `/conversations` | Yes | Thread list with last message + unread counts. |
| GET | `/messages/:userId` | Yes | Full thread; marks incoming as read. |
| POST | `/messages/:userId` | Yes | Send a message; optional `poll` payload. |
| POST | `/polls/:id/answer` | Yes | Recipient answers a poll → reveals both choices. |
| GET | `/unread-count` | Yes | Total unread messages. |
| GET | `/presence` | Yes | Currently-online user ids. |

### 7.6 Notifications & billing
| Method | Path | Auth | Purpose |
| ------ | ---- | ---- | ------- |
| GET | `/notifications` | Yes | Recent notifications + unread count. |
| POST | `/notifications/read` | Yes | Mark all my notifications read. |
| GET | `/billing/config` | No | PayPal client id, price, currency, configured flag. |
| POST | `/billing/paypal/capture` | Yes | Capture a PayPal order → grant Premium. |
| POST | `/billing/upgrade` | Yes | Manual/demo upgrade to Premium. |
| POST | `/billing/cancel` | Yes | Cancel Premium (free features persist). |
| POST | `/boost` | Yes | Activate a 24-hour Spotlight (Premium; 402 if not). |
| GET | `/profile-visitors` | Yes | Who viewed my profile (Premium). |
| POST | `/reset` | No | Reset the database to seed (demo/testing). |

> **Note:** `/reset` reseeds all data and is intended for demos/testing. Remove
> or protect it before a production launch.

### 7.7 WebSocket protocol (`/ws`)
After connecting, the client sends `{ type: "auth", token }`. Server → client
events include:

| `type` | Meaning |
| ------ | ------- |
| `ready` | Handshake complete; carries the online user list. |
| `message` | New chat message (includes an embedded poll when present). |
| `pollupdate` | A poll you authored was answered — reveal the choice. |
| `typing` | The other party is typing. |
| `presence` | Online/offline change. |
| `read` | Your messages were read (receipts). |
| `notification` / `interest` | Trigger a notification refresh. |

On serverless hosts without WebSocket support the client stops retrying and
falls back to REST polling (~every 20 s).

---

## 8. Security model

- **Authentication:** stateless JWT (`{ id }`, 7-day expiry) signed with
  `JWT_SECRET`. In production always set a fixed strong secret.
- **Password storage:** bcrypt hashes only; never returned by any endpoint.
- **Authorisation:** protected routes require a valid token; mutations are
  scoped to `req.user.id` (a member can only change their own records).
- **Privacy-by-default:** detailed profile, photos and family are withheld
  until a mutual accepted interest (see §5.1).
- **Uploads:** restricted to images, capped at 4 MB, stored outside the code
  path (`server/uploads` or `/tmp` on Vercel).
- **Data egress:** no user data leaves the server except to PayPal during a
  payment capture (only when Premium payment is enabled).
- **Hardening checklist for launch:** set `JWT_SECRET`; disable or protect
  `/api/reset`; serve over HTTPS (so the WebSocket upgrades to `wss`); put the
  process behind the platform's TLS terminator.

---

## 9. Configuration (environment variables)

| Variable | Required | Purpose |
| -------- | -------- | ------- |
| `PORT` | No (default 3000) | HTTP port; the platform sets this on Railway. |
| `JWT_SECRET` | Recommended | Signing secret for sessions; set a long random value in production. |
| `UPSTASH_REDIS_REST_URL` / `KV_REST_API_URL` | For durable data | Upstash/Vercel KV REST URL. |
| `UPSTASH_REDIS_REST_TOKEN` / `KV_REST_API_TOKEN` | For durable data | Upstash/Vercel KV REST token. |
| `PAYPAL_CLIENT_ID` | For online payment | PayPal REST client id. |
| `PAYPAL_SECRET` | For online payment | PayPal REST secret. |
| `PAYPAL_ENV` | No | `live` for production PayPal, else sandbox. |
| `PREMIUM_PRICE` | No (default `4.99`) | Premium price. |
| `PREMIUM_CURRENCY` | No (default `USD`) | Premium currency. |
| `SMTP_HOST` | For email verification | SMTP server host (e.g. Gmail, Brevo). |
| `SMTP_PORT` | No (default 587) | SMTP port (465 = implicit TLS). |
| `SMTP_SECURE` | No | `true` for port 465; defaults from the port. |
| `SMTP_USER` / `SMTP_PASS` | For email verification | SMTP credentials (e.g. a Gmail app password). |
| `SMTP_FROM` | No | From header; defaults to `Entewawek <SMTP_USER>`. |
| `VERCEL` | Auto | Set by Vercel; switches to `/tmp` paths. |

Without Redis vars the app uses a JSON file (durable locally; ephemeral on
serverless). Without PayPal vars, online card payment is disabled but the
manual/demo upgrade path still works.

---

## 10. Build, run & test

```bash
npm install
npm start           # http://localhost:3000
npm run dev         # auto-reload (node --watch)
```

- **No build step** — assets are static.
- **Demo accounts:** every seeded member uses password `password123` (e.g.
  `ananya@entewawek.demo`). Open two browsers to see real-time chat.
- **Manual verification:** exercise register → wizard → preferences → matches →
  interest → accept → chat/poll → requests → premium. Health at `/api/health`.
- **Reset state:** delete `server/data/db.json` (file mode) or `POST /api/reset`.

---

## 11. Deployment

### 11.1 Railway / VPS (recommended — full features)
Runs the whole server as one long-lived process, so WebSocket chat works.
Config included (`railway.json`, `Procfile`, health check `/api/health`).
1. Create a project from the repo (Node auto-detected, runs `npm start`).
2. Set `JWT_SECRET`, and Redis vars for durable data.
3. Deploy; the app binds `process.env.PORT` on all interfaces.

### 11.2 Vercel (serverless — REST-only messaging)
`api/index.js` exposes the Express app as a function; `vercel.json` rewrites
`/api/*` and `/uploads/*` to it; static files are served from the repo root.
Add an Upstash Redis store for persistence and set `JWT_SECRET`. Live
typing/presence require a long-running host; messaging still works over REST.

---

## 12. Known limitations & future work

- No in-app admin/moderation console in v1.0 (operator manages via env/store).
- `/api/reset` must be removed or protected for production.
- Verification is self-service, not identity-checked.
- Search/matching are tuned for small-to-medium datasets held in one blob; a
  SQL/NoSQL store behind the same interface is the scaling path.
- Notifications are in-app only (no email/push) — a natural next feature.
