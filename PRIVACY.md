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

---

## 3. Data Retention, Export & Deletion

- **Automatic Local Pruning:** You choose how long local history is kept in **Settings** (30 days, 90 days, 1 year, or 10 years). Expired sessions are pruned automatically on extension startup.
- **Export Anytime:** Export your entire history or filtered ranges as **CSV** or **JSON** at any time.
- **Delete Anytime:** Remove individual videos in **Viewing History**, wipe all local records in **Privacy & Permissions**, or delete your entire Cloud Sync account (cascading all synced sessions) in **Settings** / via `DELETE /api/auth/account`.

---

## 4. Creator Sharing (Opt-In Only)

- Creators cannot view any viewer data by default.
- A creator must cryptographically verify channel ownership via Google OAuth (`youtube.readonly`, `channels.list?mine=true`). If OAuth access is revoked, creator verification is deleted immediately (well within YouTube's 7-day revocation requirement).
- Viewers must explicitly select a channel, preview the exact shared fields, and grant access (`Totals only` by default, or `Totals + videos watched`).
- Viewers can **revoke access immediately** at any time and inspect the full **Audit History** (`granted`, `viewed_by_creator`, `revoked`, `deleted_by_viewer`).
