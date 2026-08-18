# Entewawek — Software Requirements Specification (SRS)

**Version 1.0 · 2026-08-07**

---

## 1. Introduction

### 1.1 Purpose
This document specifies the functional and non-functional requirements for
**Entewawek**, a bilingual matrimonial and family-connection web platform.
It is intended for the product owner, developers, testers and operators.

### 1.2 Product scope
Entewawek enables members to:
- create a detailed, verified matrimonial profile;
- discover and rank compatible partners by preference-based scoring;
- express interest and, once accepted, unlock each other's full profile;
- build a family profile and connect their family with other families;
- chat in real time, including playful "Virtual Date" polls;
- receive daily curated suggestions ("Match of the Day");
- optionally upgrade to a Premium membership for extra visibility features.

The platform is **religion-neutral** and serves a general (initially
Ethiopian) audience, with a full English/Amharic interface.

### 1.3 Definitions and abbreviations
| Term | Meaning |
| ---- | ------- |
| Member / User | A registered person with an account. |
| Guest | An unauthenticated visitor. |
| Interest ("love request") | A one-way signal of romantic interest toward another member. |
| Match | Two members who have an accepted interest between them (mutual unlock). |
| Family connection | A link between two members' households. |
| Premium | A paid membership tier with extra features. |
| Spotlight / Boost | A temporary promotion that floats a profile to the top of matches. |
| MOTD | Match of the Day. |
| SPA | Single-page application. |
| FR / NFR | Functional / Non-functional requirement. |

### 1.4 References
- [Technical Documentation](./TECHNICAL.md)
- [User Manual](./USER_MANUAL.md)

---

## 2. Overall description

### 2.1 User roles
| Role | Description | Access |
| ---- | ----------- | ------ |
| **Guest** | Not signed in. | Public marketing pages (Home, About, Services, Pricing, Contact), browse limited public profile cards, register, sign in. |
| **Member (Free)** | Signed-in user on the free tier. | All core features: profile, matches, interests, family, connections, chat, requests, Virtual Date, Match of the Day. |
| **Member (Premium)** | Signed-in user on the paid tier. | Everything in Free plus "Who likes you", "Who viewed me", and Spotlight boosts. |
| **System / Operator** | Person deploying and maintaining the app. | Environment configuration, database, deployment (no in-app admin panel in v1.0). |

### 2.2 Operating environment
- **Client:** any modern desktop, tablet or mobile web browser (Chrome, Edge,
  Firefox, Safari). No installation required. Responsive down to small phones.
- **Server:** Node.js 18+ runtime. Runs as one long-lived process
  (Railway/VPS) for full functionality, or as a serverless function (Vercel)
  with REST-only messaging.

### 2.3 Design and implementation constraints
- **C-1 Zero recurring third-party cost.** No paid AI API or per-request
  external service may be introduced. Matching and chat suggestions must run
  on-server.
- **C-2 Bilingual.** All user-facing text must be available in English and
  Amharic and switchable at runtime.
- **C-3 Religion-neutral.** No feature may assume or require a specific faith.
- **C-4 No build step.** The frontend is plain HTML/CSS/vanilla JS served as
  static files.
- **C-5 Single origin.** Frontend, REST API and WebSocket are served from one
  host/origin.

### 2.4 Assumptions and dependencies
- A member supplies truthful profile data; verification is self-service.
- For durable cloud data, an Upstash Redis (or Vercel KV) store is provided.
- Online card payment requires PayPal credentials; without them, Premium can
  still be granted through the demo/manual upgrade path.

---

## 3. Functional requirements

Requirements are grouped by capability. Each has a unique ID (**FR-x.y**) and
a priority: **M** = Must, **S** = Should, **C** = Could.

### 3.1 Accounts & authentication
| ID | Priority | Requirement |
| -- | -------- | ----------- |
| FR-1.1 | M | The system shall allow a guest to register with name, email, password, gender, age and basic profile fields. |
| FR-1.2 | M | The system shall store passwords only as bcrypt hashes; plaintext passwords are never persisted or returned. |
| FR-1.3 | M | The system shall authenticate members by email + password and issue a signed JWT session valid for 7 days. |
| FR-1.4 | M | The system shall let a member view and edit their own account and profile fields. |
| FR-1.5 | M | The system shall let a member permanently delete their account, cascading to their family, connections, interests and messages. |
| FR-1.6 | S | The system shall let a member request self-service verification, adding a "Verified" badge. |
| FR-1.7 | S | The system shall provide demo accounts with one-tap credential fill on the sign-in page. |

### 3.2 Profiles & discovery
| ID | Priority | Requirement |
| -- | -------- | ----------- |
| FR-2.1 | M | The system shall let members complete a detailed, schema-driven profile via a multi-step wizard with progress, validation and draft autosave. |
| FR-2.2 | M | The system shall let members upload a profile photo (image, ≤ 4 MB). |
| FR-2.3 | M | The system shall provide search across name, city, profession, community and bio. |
| FR-2.4 | M | The system shall provide filters (gender, profession, city, community, age range, verified-only) and sorting (recency, age, name). |
| FR-2.5 | M | The system shall hide a member's detailed profile, photo gallery and family from others until an interest between them is accepted. |
| FR-2.6 | S | The system shall record profile visits (viewer → owner) for the "Who viewed me" feature. |

### 3.3 Matching & compatibility
| ID | Priority | Requirement |
| -- | -------- | ----------- |
| FR-3.1 | M | The system shall let members set partner preferences (age range, gender, cities, communities, professions). |
| FR-3.2 | M | The system shall rank candidates with a 0–100 compatibility score and list the reasons for each match. |
| FR-3.3 | M | The system shall only match a member with the opposite gender (a bride sees grooms; a groom sees brides). |
| FR-3.4 | M | The system shall float mutually-accepted matches to the top of the matches list, then Spotlight-boosted profiles, then by score. |
| FR-3.5 | S | The system shall provide an on-server "Smart match insight" summarising shared points and considerations between two members. |
| FR-3.6 | C | The system shall present one deterministic "Match of the Day" per member that is stable for the day and refreshes at midnight. |

### 3.4 Interests, requests & privacy unlock
| ID | Priority | Requirement |
| -- | -------- | ----------- |
| FR-4.1 | M | The system shall let a member express interest in another member. |
| FR-4.2 | M | The system shall let the recipient accept or decline an interest. |
| FR-4.3 | M | On acceptance, the system shall unlock the full detailed profile of **both** members to each other. |
| FR-4.4 | M | The system shall present a unified "Requests" inbox containing pending love interests and family-connection requests. |
| FR-4.5 | M | The system shall present accept/decline actions **only** on the Requests page; notifications are informational only. |
| FR-4.6 | S | The system shall let a member see who they have sent interests to, split into accepted and pending. |
| FR-4.7 | S | The system shall celebrate an acceptance with a heart-shower animation. |

### 3.5 Family & family connections
| ID | Priority | Requirement |
| -- | -------- | ----------- |
| FR-5.1 | M | The system shall let a member add, view and remove family members (relation, age, profession, company, city, contact, notes, photo). |
| FR-5.2 | M | The system shall let a member send a family-connection request to another member. |
| FR-5.3 | M | The system shall let the recipient accept or decline a family-connection request; on acceptance both households are linked. |
| FR-5.4 | S | The system shall visualise a connected family's members. |

### 3.6 Messaging & Virtual Date
| ID | Priority | Requirement |
| -- | -------- | ----------- |
| FR-6.1 | M | The system shall let members exchange text messages in a conversation thread. |
| FR-6.2 | M | The system shall deliver messages in real time over WebSocket where available, with a REST fallback and periodic polling. |
| FR-6.3 | S | The system shall show typing indicators, online/offline presence and read receipts. |
| FR-6.4 | S | The system shall provide on-server chat "icebreaker" opener suggestions based on the other member's profile. |
| FR-6.5 | S | The system shall provide a Virtual Date game with decks: Would You Rather, This or That, Deep Questions, Fun & Flirty. |
| FR-6.6 | S | The system shall let a member send a two-option Virtual Date question to a match as an interactive **poll**, carrying the sender's own hidden choice. |
| FR-6.7 | S | The system shall hide the sender's choice until the recipient answers, then reveal both choices with a playful verdict, updating the sender's card live. |

### 3.7 Notifications
| ID | Priority | Requirement |
| -- | -------- | ----------- |
| FR-7.1 | M | The system shall notify a member of new interests, accepted interests, family-connection requests and accepted connections. |
| FR-7.2 | M | The system shall show an unread notification badge and mark notifications read when opened. |

### 3.8 Premium membership & payments
| ID | Priority | Requirement |
| -- | -------- | ----------- |
| FR-8.1 | M | The system shall offer a Premium tier and display pricing. |
| FR-8.2 | M | The system shall gate "Who likes you", "Who viewed me" and Spotlight boosts to Premium members. |
| FR-8.3 | M | The system shall let a Premium member activate a 24-hour Spotlight boost that floats their profile to the top of matches. |
| FR-8.4 | S | The system shall support online upgrade via PayPal when configured, and a manual/demo upgrade path otherwise. |
| FR-8.5 | S | The system shall let a member cancel Premium; on cancellation the free features (including smart matching) continue to work. |

### 3.9 Internationalisation & experience
| ID | Priority | Requirement |
| -- | -------- | ----------- |
| FR-9.1 | M | The system shall toggle the entire UI between English and Amharic at runtime and remember the choice. |
| FR-9.2 | S | The system shall present an animated, responsive interface (mobile, tablet, desktop) and respect `prefers-reduced-motion`. |
| FR-9.3 | C | The system shall include ambient delight: a roaming penguin mascot on Home that showers hearts when tapped. |

---

## 4. Non-functional requirements

### 4.1 Performance
| ID | Requirement |
| -- | ----------- |
| NFR-P1 | Typical REST responses shall complete in under 300 ms for the seeded/small dataset on a standard host. |
| NFR-P2 | Real-time chat delivery latency shall be under ~1 s between two online members on a WebSocket-capable host. |
| NFR-P3 | The frontend shall load and become interactive without a build step; assets are static and cacheable. |

### 4.2 Scalability & availability
| ID | Requirement |
| -- | ----------- |
| NFR-S1 | The persistence layer shall be swappable (JSON file ↔ Redis blob) behind one interface without route changes. |
| NFR-S2 | The app shall expose a health endpoint (`/api/health`) reporting store connectivity for uptime checks. |
| NFR-S3 | The app shall run on a free-tier host and degrade gracefully (REST-only messaging) where WebSockets are unavailable. |

### 4.3 Security & privacy
| ID | Requirement |
| -- | ----------- |
| NFR-SEC1 | Passwords shall be hashed with bcrypt; secrets (JWT, tokens) shall come from environment variables in production. |
| NFR-SEC2 | Protected endpoints shall require a valid JWT; a member may only modify their own data. |
| NFR-SEC3 | Detailed profile data shall be disclosed only after a mutual accepted interest (privacy-by-default). |
| NFR-SEC4 | Uploads shall be restricted to images and capped at 4 MB. |
| NFR-SEC5 | The system shall not transmit user data to any third party except the payment provider (PayPal) when a payment is made. |

### 4.4 Usability & accessibility
| ID | Requirement |
| -- | ----------- |
| NFR-U1 | All primary flows shall be operable on a phone screen with a single thumb. |
| NFR-U2 | The UI shall be fully bilingual with no mixed-language screens after a toggle. |
| NFR-U3 | Motion shall be reduced or disabled when the user's OS requests reduced motion. |
| NFR-U4 | Interactive controls shall have accessible labels. |

### 4.5 Maintainability & portability
| ID | Requirement |
| -- | ----------- |
| NFR-M1 | The frontend shall be framework-free vanilla JS to minimise dependencies and build tooling. |
| NFR-M2 | Static assets shall be cache-busted via a version query string so deployments are picked up immediately. |
| NFR-M3 | The app shall run unchanged on Node.js across Linux/macOS/Windows and on Railway, a VPS, or Vercel. |

### 4.6 Compliance & cost
| ID | Requirement |
| -- | ----------- |
| NFR-C1 | The system shall incur no mandatory recurring third-party cost to operate. |
| NFR-C2 | The system shall be religion-neutral in content and features. |

---

## 5. Acceptance criteria (representative)

- A guest can register, sign in, complete the wizard and appear in search.
- A female member's matches contain only male candidates (and vice-versa),
  ordered matched → boosted → score.
- Expressing interest then having it accepted unlocks the full profile for
  **both** parties and places each at the top of the other's matches.
- Accept/decline controls appear only on the Requests page; the bell shows
  informational notifications with an "Open Requests" link.
- Sending a Would-You-Rather poll hides the sender's choice until the
  recipient answers, then reveals both with a verdict and updates live.
- Switching to Amharic translates every visible label; the choice persists on
  reload.
- Premium-only pages are locked for free members and unlocked after upgrade.
- `/api/health` returns store connectivity; the app still serves after a cold
  start with seeded demo data.
