# Security & Performance Review (Phase 6)

## 1. Security Audit Summary

| Area | Control Implemented | Verification |
| :--- | :--- | :--- |
| **Extension Least Privilege** | `manifest.json` requests only `storage` and `https://www.youtube.com/*` (`optional_host_permissions` only for local API sync). No `tabs`, `history`, or `<all_urls>`. | Inspected `apps/extension/public/manifest.json`. |
| **Pre-Consent Protection** | `trackingEnabled` defaults to `false`; content script and background worker block recording until explicit opt-in. | Verified by `tracker.test.ts` and `extension.spec.ts`. |
| **Password & Auth Hygiene** | Never collects YouTube passwords. CreatorPass passwords hashed with `node:crypto` `scrypt` + 16-byte random salt and `timingSafeEqual`. JWT signed via `jose` (HS256). | Verified in `apps/api/src/app.test.ts`. |
| **Cross-User Isolation (IDOR)** | All `/api/sessions` and `/api/sharing` queries derive `userId` strictly from verified JWT (`req.user.id`). Cross-user read/delete/overwrite attempts return `404` or `403`. | Verified in `apps/api/src/app.test.ts` & `sharing.test.ts`. |
| **Creator Authorization** | Creator ownership verified via `youtube.readonly` (`channels.list?mine=true`); `GET /api/creator/analytics` joins `watch_sessions` with `sharing_grants.status = 'active'` scoped to verified channel keys. | Verified in `apps/api/src/sharing.test.ts`. |
| **XSS & Injection Prevention** | Zero `dangerouslySetInnerHTML`, `eval`, or `new Function` in `apps/` and `packages/` source. Parameterized Drizzle SQL queries. CSV exports neutralize `=`, `+`, `-`, `@` formula prefixes. | Verified via `grep` scan and `export.test.ts`. |
| **API Hardening** | `helmet` headers, explicit CORS allowlist, `express-rate-limit` on `/api/auth` and `/api/sessions`, and `512kb` JSON body limit. | Configured in `apps/api/src/app.ts`. |
| **YouTube 30-Day Cache Rule** | `metadata_cache` in IndexedDB and `videos`/`channels` in PostgreSQL store `metadataExpiresAt` (`+30 days`), with automatic expiry check and `/api/sessions/maintenance/purge-expired-metadata`. | Verified in `apps/extension/src/storage/db.test.ts`. |

## 2. Performance & Bundle Hygiene

- **Code-Split Chunks:** Both `apps/web` and `apps/extension` split React (`vendor-react`) and Recharts (`vendor-charts`) into separate chunks so initial load and caching remain fast.
- **Minimal Content Script Footprint:** `apps/extension/dist/content.js` compiles to ~64 KB uncompressed (~15.6 KB gzipped) and attaches listeners only to `<video>` media events, YouTube SPA events, and `#movie_player` `class` attribute changes—never observing `document.body`.
- **Sleep/Clock Jump Guard:** `MAX_TICK_DELTA_MS = 10_000` prevents laptop sleep intervals from inflating watch time.
