# CreatorPass Privacy Policy & Platform Compliance

**Effective Date:** December 2026  
**Scope:** CreatorPass Chrome Extension, Personal Dashboard, and Optional Self-Hosted Sync API.

---

## 1. Core Privacy Commitments

1. **Private by Default (Explicit Opt-In):** On installation, CreatorPass tracking is **disabled**. No viewing activity is recorded until you click **Agree & Enable Tracking** inside the extension UI.
2. **Never Collects YouTube Passwords:** CreatorPass never asks for, accesses, or stores your YouTube or Google password.
3. **Never Collects Unrelated Browsing History:** The extension declares host permissions strictly for `https://www.youtube.com/*` and requests only the `storage` Chrome permission. Websites outside `youtube.com` (including third-party embeds) are never observed.
4. **Local-First Storage:** All viewing sessions are saved locally on your computer in IndexedDB. Data leaves your browser **only** if you explicitly create and sign into a CreatorPass Cloud Sync account.
5. **No Sale or Advertising Use:** Your viewing data is never sold, rented, or used for advertising, profiling, or data brokering, in strict compliance with the Chrome Web Store **Limited Use** policy.

---

## 2. What Data Is Recorded & Why

When you enable tracking and actively watch a video on `youtube.com`:

| Field | Purpose |
| :--- | :--- |
| **Video ID & Title** | Displays which videos you watched (cleaned of `(1)` notification prefixes). |
| **Channel Name & Handle/ID** | Groups watch time by creator and supports channel reports. |
| **Active Watch Duration** | Counts real playback time while excluding pauses, buffering, hidden tabs, and ads. |
| **Start / End Timestamps** | Powers daily viewing charts and monthly reports. |

Official video titles and creator names may be resolved via YouTube's public `oEmbed` endpoint (`https://www.youtube.com/oembed`) and cached locally for up to **30 calendar days** in accordance with YouTube API Services caching limits.

**Server-side snapshot scrubbing:** When Cloud Sync is enabled, `watch_sessions` stores `title_snapshot` and `channel_name_snapshot` copied from sync payloads. The maintenance route `POST /api/sessions/maintenance/purge-expired-metadata` nulls those two snapshots for rows older than `SNAPSHOT_MAX_AGE_DAYS` (positive integer env var, default `30`). The row's `video_id`, `channel_id`, watch duration, and timestamps are preserved. If a snapshot is missing, the dashboard and CSV/JSON exports display `Title unavailable (<videoId>)` (and `Unknown channel` for a missing channel name) instead of a blank value.

> **TODO (human decision):** Confirm whether server-side snapshot scrubbing at `SNAPSHOT_MAX_AGE_DAYS` (and the choice to keep the `watch_sessions` row, `video_id`, `channel_id`, and watch time) is acceptable under the intended YouTube API Services / privacy policy interpretation. This has not been policy-reviewed.

---

## 3. Data Retention, Export & Deletion

- **Automatic Local Pruning:** You choose how long local history is kept in **Settings** (30 days, 90 days, 1 year, or 10 years). Expired sessions are pruned automatically on extension startup.
- **Local IndexedDB decision:** The title and channel-name snapshots stored in the extension's local IndexedDB on your own device are **not** scrubbed on the server's `SNAPSHOT_MAX_AGE_DAYS` schedule; local history remains until you delete it or your chosen local retention period prunes it. Only server-side `watch_sessions` snapshots are nulled.
- **Export Anytime:** Export your entire history or filtered ranges as **CSV** or **JSON** at any time.
- **Delete Anytime:** Remove individual videos in **Viewing History**, wipe all local records in **Privacy & Permissions**, or delete your entire Cloud Sync account (cascading all synced sessions) in **Settings** / via `DELETE /api/auth/account`.

> **TODO (human decision):** Confirm that leaving local IndexedDB snapshots untouched on the user's device (while scrubbing server-side snapshots after `SNAPSHOT_MAX_AGE_DAYS`) is the intended privacy behavior. This has not been policy-reviewed.

---

## 4. Creator Sharing (Opt-In Only)

- **Policy gate (default off):** Creator sharing is a preview and is disabled by default (`CREATOR_SHARING_ENABLED=false`). While disabled, creator verification, creator analytics, and grant-creation endpoints return HTTP `503`; the dashboard labels the feature **Preview, not enabled**. Enabling it requires a human to complete and sign off [docs/POLICY_REVIEW.md](./docs/POLICY_REVIEW.md). This repository does not claim that the feature has been legally or policy reviewed.
- Creators cannot view any viewer data by default.
- A creator must cryptographically verify channel ownership via Google OAuth (`youtube.readonly`, `channels.list?mine=true`). If OAuth access is revoked, creator verification is deleted immediately (well within YouTube's 7-day revocation requirement).
- Viewers must explicitly select a channel, preview the exact shared fields, and grant access (`Totals only` by default, or `Totals + videos watched`).
- **Minimum viewer suppression:** Creator analytics for a channel are suppressed (no totals, session counts, or video rows) when fewer than `CREATOR_MIN_VIEWERS` distinct viewers (default `5`) hold active grants. Below the threshold the response only says `fewer than N` and never returns the exact viewer count. For `session_summary`, a per-video row is shown only if at least `CREATOR_MIN_VIEWERS` distinct viewers watched that video.
- Viewers can **revoke access immediately** at any time and inspect the full **Audit History** (`granted`, `viewed_by_creator`, `revoked`, `deleted_by_viewer`).
