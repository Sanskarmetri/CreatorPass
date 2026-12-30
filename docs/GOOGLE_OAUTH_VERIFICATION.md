# Google OAuth Verification Notes (Draft — Not Submitted)

> **Status:** Draft only. No Google Cloud OAuth verification, consent-screen review, or sensitive-scope request has been submitted. Creator sharing is gated off by default (`CREATOR_SHARING_ENABLED=false`), and human policy review in `docs/POLICY_REVIEW.md` is incomplete. Nothing here is legal or policy approval.

## 1. Requested Scope

| Scope | Why it is requested | How data is used | Storage / retention |
| :--- | :--- | :--- | :--- |
| `https://www.googleapis.com/auth/youtube.readonly` | Allows a creator to prove ownership of a YouTube channel during the optional creator-verification flow. The backend calls `channels.list` with `mine=true` and `part=snippet` (or equivalent minimal fields) to read the authenticated user's channel ID, handle, and title. | Only to match the creator to their own channel and scope sharing analytics to that channel. Not used for uploading, modifying, or deleting YouTube data. | The OAuth access token is used transiently for verification and is **not stored** in the database. The verified channel profile (`channelId`, handle/title, verification method, timestamps) is stored; if the Google OAuth grant is revoked, the creator profile is deleted. |

**Why `youtube.readonly` is the minimum scope:** Channel-ownership verification requires reading the authenticated account's own channel metadata from the YouTube Data API. The extension does not request write/publish scopes, and regular local watch tracking does not call Google OAuth.

**TODO (human decision):** Confirm with a Google OAuth reviewer whether `youtube.readonly` is still the minimum available scope for the implemented `channels.list` verification call, or whether a narrower scope/flow is available. Do not claim verification is approved before Google confirms.

## 2. Data-Handling Notes for the Verification Form

- **Single purpose:** Personal YouTube watch-time analytics, with optional consent-based creator sharing.
- **Consent:** The user actively initiates creator channel verification and consents to sharing scope per channel (`aggregate_only` default or `session_summary`). Viewers can revoke access at any time.
- **No sale/advertising:** OAuth-derived channel data is never sold, rented, or used for advertising or profiling.
- **Minimum viewer suppression:** Creator analytics are not returned below `CREATOR_MIN_VIEWERS` distinct viewers (default 5); responses show only `fewer than N`. Per-video rows are hidden below the threshold.
- **Retention/delete flow:** Server-side watch-session title/channel snapshots older than `SNAPSHOT_MAX_AGE_DAYS` (default 30) are nulled by the maintenance route; users can revoke creator grants or delete their Cloud Sync account (`DELETE /api/auth/account`), cascading synced sessions.
- **No token storage:** The backend does not persist the OAuth access token. Verify this remains true in the deployed code and infrastructure logs before submitting.

> **TODO (human decision):** Document the production OAuth client ID, authorized redirect URIs, verified domains, and deletion-request contact in the Google Cloud project before submitting. Those values are not present in this repository.

## 3. Demo Video Outline (To Record — Not Recorded)

Record a short, unedited screen capture of the production-like flow using a test Google account/channel. Show the actual OAuth consent screen and the minimal scope.

1. **Install / open:** Show CreatorPass extension installed and tracking off by default; point out the single purpose and the dashboard **Preview, not enabled** state while `CREATOR_SHARING_ENABLED=false`.
2. **Sign in to Cloud Sync:** Show a user registering/signing into the self-hosted CreatorPass API (no YouTube password entered into CreatorPass).
3. **Start creator verification:** Open **Creator Portal**, click **Verify Channel / Connect Google OAuth** (or equivalent button in the build), and show the redirect to Google's OAuth consent screen.
4. **Consent screen:** Pause on the consent screen showing the app name and the `youtube.readonly` scope description. Explain that it is used only to read the creator's own channel identity.
5. **Grant and verify:** Show the callback returning to Creator Portal and the verified channel profile (channel title/handle) appearing.
6. **Viewer consent/preview (if enabled for demo):** Show a viewer selecting a channel, previewing shared fields, choosing `Totals only` or `Totals + videos watched`, and granting access.
7. **Suppression demonstration:** Show that with fewer than `CREATOR_MIN_VIEWERS` viewers, Creator Portal displays **Not enough viewers yet** and no totals/video data; explain the `fewer than N` response.
8. **Revocation / deletion:** Show a viewer revoking a grant and the creator losing access; show account deletion or profile disconnect path. Point out that OAuth tokens are not stored.
9. **End card:** Note that verification and policy review are pending human/Google approval; do not claim approval in the video.

**TODO (human):** Record the video after the final UI labels/buttons are frozen, verify it contains no real personal data, and upload it only with the actual verification request.

## 4. Pre-Submission Checklist (All Unchecked)

- [ ] Production OAuth consent screen configured with correct app name, logo, support email, and privacy policy URL.
- [ ] Authorized domains verified in Google Search Console.
- [ ] `youtube.readonly` scope justified and minimized.
- [ ] Demo video recorded using the checklist above and shows the real consent screen.
- [ ] Data deletion process documented and tested on production-like data.
- [ ] Human policy/legal sign-off completed in `docs/POLICY_REVIEW.md`.
- [ ] Verification request submitted by an authorized human (not performed by this repository).
