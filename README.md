# CreatorPass

**Privacy-first personal YouTube viewing analytics.**

CreatorPass lets you see where your YouTube time actually goes—with a Chrome extension that tracks your playback locally only after you explicitly turn it on, a dark-first personal dashboard, and optional per-channel sharing with verified creators.

> **Key Privacy Guarantee:** CreatorPass **never** asks for your YouTube or Google password, **never** collects browsing history from other websites, and keeps all watch data local on your device unless you explicitly opt into Cloud Sync.

---

## Features

- **Chrome Manifest V3 Tracker (`apps/extension`):**
  - Starts **paused** on install; requires clicking **Agree & Enable Tracking** on a prominent privacy disclosure page.
  - Accurately measures active playback time (`play`, `pause`, `ended`, buffering, tab visibility, playback speed) while excluding pre-roll/mid-roll ads (`#movie_player.ad-showing`).
  - Handles YouTube single-page navigation cleanly (`yt-navigate-start`, `yt-navigate-finish`) without stale title carryover or `(1)`/`(2)` notification prefix clutter.
  - Recovers interrupted sessions safely across browser restarts and stores everything first in **IndexedDB**.
- **Personal 7-Page Dashboard (`apps/web` & bundled `dashboard.html`):**
  - **Overview**, **Viewing History**, **Channels** (with clickable channel reports), **Videos**, **Monthly Reports**, **Privacy & Permissions**, **Creator Portal**, and **Settings**.
  - Custom date ranges, CSV/JSON export (with spreadsheet formula-injection escaping), single-session removal, and full local wipe.
- **Optional Cloud Sync & Creator Sharing (`apps/api` + PostgreSQL):**
  - Self-hosted Node.js + Express + Drizzle ORM + PostgreSQL backend.
  - Enforces strict per-user isolation and backend-verified creator sharing grants (`aggregate_only` default or `session_summary`) with instant revocation and audit logs.

---

## Tech Stack & Dependency Rationale

| Module | Stack | Why Chosen |
| :--- | :--- | :--- |
| **Shared Core** | TypeScript + `zod` | Single source of truth for schemas, analytics aggregations, CSV export, and tracker state machine. |
| **Chrome Extension** | Manifest V3 + React + `idb` | Minimal `storage`-only permissions, zero-bloat 1.2 KB IndexedDB wrapper, self-contained Vite bundles. |
| **Dashboard UI** | React + Vite + Tailwind CSS + Recharts + `lucide-react` | Fast builds, dark-first frosted glass styling, accessible responsive layout, composable charts. |
| **Backend API** | Node.js + Express 5 + Drizzle ORM + `pg` + `jose` + `helmet` | Lightweight type-safe SQL, native Node `scrypt` password hashing, strict JWT auth & rate limiting. |
| **Testing** | Vitest + Testing Library + `PGlite` + Playwright | Fast unit tests, real PostgreSQL SQL integration tests without external daemons, and real Chromium extension E2E. |

---

## Project Structure

```text
CreatorPass/
├── packages/shared/       # Shared types, analytics math, tracker state machine, CSV/JSON export
├── apps/web/              # React dashboard (standalone demo preview + shared UI components)
├── apps/extension/        # Chrome MV3 extension (onboarding, popup, tracker, local dashboard)
├── apps/api/              # Optional Express + PostgreSQL backend & creator sharing API
├── docs/                  # Installation, security/performance, and demo screenshot docs
├── docker-compose.yml     # Free local PostgreSQL 16 setup
└── PRIVACY.md             # Data collection, retention, and Limited Use policy
```

---

## Quick Start (macOS / Linux)

### 1. Install dependencies & build

```bash
npm install
npm run build
```

### 2. Load the Chrome Extension (100% Free — No Store Fee)

See [docs/INSTALL_CHROME.md](./docs/INSTALL_CHROME.md) for illustrated steps:
1. Open Chrome and navigate to `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose `apps/extension/dist`.
4. Click **Agree & Enable Tracking** on the onboarding page, watch a YouTube video, and click **Open Full Dashboard** from the CreatorPass popup.

### 3. Preview the Standalone Demo Dashboard (Optional)

```bash
npm run dev
```

Opens the clearly labeled Sample Demo Data preview on `http://127.0.0.1:5179/`.

### 4. Run Optional PostgreSQL + Cloud Sync API (Optional)

```bash
cp .env.example .env
docker compose up -d
npm run dev:api
```

Then open **Settings → Cloud Sync (Optional)** inside the dashboard to create a CreatorPass account and sync your local history.

---

## Running Tests

```bash
# Typecheck across all 4 workspaces
npm run typecheck

# Unit, storage, component, and PostgreSQL/PGlite API isolation tests
npm run test

# Browser E2E tests (Dashboard + real Chromium MV3 Extension)
npm run test:e2e --workspace=@creatorpass/web
npm run test:e2e --workspace=@creatorpass/extension
```

---

## Documentation

- [PRIVACY.md](./PRIVACY.md) — Privacy policy, YouTube/Chrome policy alignment, and retention rules
- [docs/INSTALL_CHROME.md](./docs/INSTALL_CHROME.md) — Step-by-step Chrome installation guide
- [docs/SECURITY_AND_PERFORMANCE.md](./docs/SECURITY_AND_PERFORMANCE.md) — Security controls and bundle metrics
- [docs/DEMO_AND_SCREENSHOTS.md](./docs/DEMO_AND_SCREENSHOTS.md) — UI walkthrough and screenshots
