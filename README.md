# LIFEOS — The AI Operating System for Everyday Life

> **Never forget an important thing. Never lose control of your life.**

LIFEOS is a personal life-management platform that brings tasks, deadlines,
documents, finance awareness, emergency information, family coordination and
opportunities into one intelligent, premium dashboard — instead of switching
between a dozen apps.

![Node](https://img.shields.io/badge/Node-Express-339933) ![PWA](https://img.shields.io/badge/PWA-installable-7dd3a8) ![Privacy](https://img.shields.io/badge/Data-on--device-blue)

## Live / Run

```bash
npm install
npm start          # http://localhost:3000
```

Deploy: import this repo into **Vercel** (framework preset: Other / Express is
auto-detected; root `./`). No environment variables are required for this build.

**Install as an app:** LIFEOS is a PWA (`manifest.webmanifest` + service worker).
On the deployed site use the browser's **Install app / Add to Home Screen**.

### App Store note (honest)

A native **Apple App Store** release cannot be done from a web repo alone: it
requires a paid **Apple Developer Program** account ($99/yr), a native or
wrapped build (e.g. Capacitor / React Native), App Store review, and signing
certificates. The PWA is the installable app today; wrapping this codebase with
Capacitor is the documented path to the stores.

## LIFEOS 2.0 — Gamified Edition 🎮

- **Player HUD** — XP, level with progress ring/bar, coins, daily streak, badges.
- **Quests** — daily/weekly quests auto-generated from real tasks, habits and games; claim XP/coins.
- **Achievements** — 12 unlockable badges with confetti + level-up celebrations.
- **Mini-games (all playable, all award XP)** — Focus Timer (Pomodoro 1/5/25 min), Memory Match (8 pairs), Reaction Challenge (ms score), Typing Challenge (WPM), Habit Streak game (daily check-ins).
- **Schedule** — today's timeline with NOW marker, time-blocked tasks, next-7-days, calendar.
- **Local leaderboard + XP-this-week chart** — your real XP vs clearly-labelled demo rivals, on-device.
- **Design** — glassmorphism, animated gradient mesh, grid overlay, micro-animations, dark/light, responsive, reduced-motion support.

## Features (all genuinely interactive)

- **Overview dashboard** — greeting, AI ask bar, today's priorities, deadlines,
  financial overview with category bars, mini calendar, recommended actions,
  family activity.
- **AI Assistant** — on-device, rule-based natural-language parsing:
  `add task submit assignment tomorrow`, `remind me to call home on friday`,
  `add expense 450 food`, `what is due this week?`, `summarize my life`,
  `search internship`, subscription/duplicate checks. It only reports facts from
  data you stored — it never invents deadlines, figures or personal facts.
- **Smart Documents** — upload text/Markdown/CSV/JSON (full extraction) or
  PDF/images (metadata in this build). Extracts dates and ₹ amounts,
  auto-categorises (Bills, Career, Education, Identity, Health, Finance),
  summarises, full-text search, one-click reminder creation.
- **Deadline Guardian** — tasks CRUD, priority, category, assignee,
  complete/reopen, snooze 1 day, overdue/today badges, filters.
- **Finance Awareness** — expenses + recurring subscriptions, monthly summary,
  category breakdown, **duplicate-subscription detection**. Never initiates payments.
- **Emergency Vault** — PIN gate (SHA-256 hashed), essential info, trusted
  contacts with tap-to-call, access log, lock/unlock.
- **Family** — members, assign household tasks, family task board.
- **Opportunity Finder** — curated internships/scholarships/schemes with
  **official source links**, save/bookmark, add-deadline-task. Verify deadlines
  at the source; never pay to apply.
- **Settings** — profile name, dark/light theme, JSON export, clear/reset demo,
  delete-everything.
- **Demo data** is clearly labelled ("Demo data" pill + `Demo:` prefixes) and
  removable in one click. No fake buttons, no fake analytics.

## Architecture

```
lifeos-dalli/
├── server.js              Express server: static hosting, security headers,
│                          /api/health, /api/opportunities, SPA fallback
├── public/
│   ├── index.html         App shell (sidebar, topbar, view mount)
│   ├── style.css          Premium design system, dark/light, responsive
│   ├── app.js             State, AI parser, document intelligence, all views
│   ├── manifest.webmanifest + sw.js + icon.svg   PWA install/offline
├── .env.example           Optional configuration template
└── README.md
```

**State & persistence:** user data is stored in the browser's `localStorage`
(`lifeos-v1`) — private by design, works offline, zero sign-up. This makes the
app deployable anywhere static/Express hosting works (Vercel included) with no
database to provision.

**Production roadmap (documented, not faked):** the full vision — Next.js +
TypeScript frontend, PostgreSQL + Prisma, secure auth with RBAC, OpenAI-powered
assistant with embeddings/RAG over documents, OCR pipeline, encrypted cloud
file storage, background reminder jobs, email/push notifications — maps cleanly
onto the modules above: each view becomes a route, `state` becomes per-user
tables (`users, tasks, documents, expenses, vault_entries, family_groups,
opportunities`), and the rule-based parser becomes an LLM orchestration layer
with the same intent contract (add task / log expense / search / summarize).

## Security & privacy

- No private data leaves the device in this build; no API keys in frontend code.
- Vault PIN is SHA-256 hashed, never stored in plain text, excluded from exports.
- Server sets `nosniff`, `X-Frame-Options: DENY`, referrer and permissions policies.
- All user content is HTML-escaped before rendering (XSS-safe).
- Explicit consent model: sharing (family/vault) is manual; nothing is exposed
  automatically; no training on private documents.
- Production deployment must add: HTTPS everywhere, encryption at rest,
  per-user data isolation with authorization checks on every sensitive API,
  audit logs, and data export/deletion (export + delete already work client-side).

## API

| Endpoint | Description |
|---|---|
| `GET /api/health` | `{ ok, app, version, time }` |
| `GET /api/opportunities` | Curated opportunities + verification disclaimer |

## Environment

See `.env.example`. Only `PORT` is read by this build; the remaining variables
document the production AI/database/storage integration points.

## License

MIT
