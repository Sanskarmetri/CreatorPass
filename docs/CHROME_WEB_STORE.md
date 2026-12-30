# Chrome Web Store Readiness (Draft — Not Submitted)

> **Status:** Draft only. No Chrome Web Store listing, package, or privacy-practices form has been submitted. Every item below requires human review and confirmation. The extension currently includes simple **placeholder icons** (`16/32/48/128`) that should be replaced with final brand assets before publication.

## 1. Manifest and Package Check

Checked `apps/extension/public/manifest.json` and `apps/extension/dist/manifest.json`:

| Requirement | Current value / result | Notes |
| :--- | :--- | :--- |
| Manifest version | MV3 | Uses a module service worker and IIFE content script. |
| Name | `CreatorPass — Personal YouTube Analytics` (41 chars) | Within Chrome's 45-character limit. |
| Short description | `Privacy-first personal YouTube watch time tracker. Only records after explicit opt-in consent.` (95 chars) | Within the 132-character limit. |
| Version | `0.1.0` | Valid Chrome version format. |
| Icons | `icons/icon16.png`, `icon32.png`, `icon48.png`, `icon128.png` | Present, valid PNGs; **placeholder art** generated for packaging. |
| Action popup | `popup.html` + `default_icon` | Present. |
| Permissions | `storage` only | Minimum needed for consent/settings and IndexedDB/local extension state. |
| Host permissions | `https://www.youtube.com/*` only | Required for the YouTube watch-page content script. |
| Optional host permissions | `http://127.0.0.1/*`, `http://localhost/*` | Requested only for optional local Cloud Sync API. |
| Content security policy | Default MV3 CSP | No remote code or `eval`. |

### Packaging command

`npm run package:extension` builds the extension and writes `release/creatorpass-extension-v0.1.0.zip` containing only the contents of `apps/extension/dist/` at the archive root. Source maps (`*.map`) and `.env*` files are excluded. `release/` is git-ignored.

### Potential Store Review Blockers / Gaps (Human TODO)

- [ ] **Privacy policy URL:** A publicly hosted privacy policy URL is required in the listing; `PRIVACY.md` is only a repository file today.
- [ ] **Screenshots / promotional assets:** The repository does not contain final Chrome Web Store screenshots (at least one 1280×800 or 640×480 screenshot is required) or promotional images. See `docs/DEMO_AND_SCREENSHOTS.md`.
- [ ] **Final icons:** Replace the four placeholder PNG icons with final brand assets.
- [ ] **Human policy/legal review:** Complete `docs/POLICY_REVIEW.md`; do not describe the extension as approved or compliant until a human reviewer signs off.
- [ ] **OAuth verification:** Complete `docs/GOOGLE_OAUTH_VERIFICATION.md` if creator sharing/OAuth is enabled in a release.
- [ ] **Store data-safety answers:** Re-verify every answer below against the final hosted build before submitting.

## 2. Store Listing Draft (TODO: edit and human-approve)

**Name:** CreatorPass — Personal YouTube Analytics

**Short description:** Privacy-first personal YouTube watch time tracker. Only records after explicit opt-in consent.

**Detailed description (draft):**

> CreatorPass is a privacy-first personal analytics dashboard for your own YouTube viewing. Tracking is off by default and only begins after you explicitly choose **Agree & Enable Tracking**. CreatorPass never asks for your YouTube or Google password and never observes sites outside `youtube.com`.
>
> See active watch time, session history, channels, videos, daily trends, and monthly reports. Your sessions stay in local IndexedDB on your device unless you choose to create a Cloud Sync account. Export your data as CSV or JSON and delete sessions at any time.
>
> An optional self-hosted Cloud Sync backend can sync your sessions and support consent-based creator sharing. Creator sharing is a preview and is disabled by default (`CREATOR_SHARING_ENABLED=false`); it requires explicit viewer grants, revocation, audit history, minimum-viewer suppression, and human policy review before an operator enables it.

**Category suggestion:** Productivity (or Tools) — TODO: human decision.

**TODO (human decision):** Confirm final support URL, homepage URL, privacy policy URL, developer contact, and whether Cloud Sync/creator sharing should be mentioned in the public listing before those paths are enabled.

## 3. Permission Justifications

| Permission | Justification (draft for review) |
| :--- | :--- |
| `storage` | Stores the user's explicit tracking consent, tracking/retention settings, and local extension state. Does not provide access to unrelated browsing history. |
| `https://www.youtube.com/*` host permission | Required for the content script to detect playback state on YouTube watch/Shorts pages and record active watch time only after consent. The script does not run on other sites. |
| `http://127.0.0.1/*` and `http://localhost/*` optional host permissions | Optional only; used when the user configures a local/self-hosted CreatorPass API for Cloud Sync. Not requested at install. |
| Remote code | None. All code is bundled in the extension package; no `eval`, no remote script loading. |
| Tabs / history / cookies / webRequest | Not requested. |

## 4. Single-Purpose Statement

> CreatorPass has one purpose: to measure and display the user's own YouTube watch time and viewing history after explicit opt-in consent. Optional Cloud Sync and consent-based creator sharing are user-initiated extensions of that same personal-analytics purpose.

**TODO (human review):** Confirm this single-purpose statement matches the final hosted build and Chrome Web Store policy interpretation.

## 5. Privacy Practices Answers (Draft — Not Submitted)

| Question | Draft answer |
| :--- | :--- |
| Does the extension collect personally identifiable information? | No email/password is collected by the extension. If the user creates an optional Cloud Sync account, email/display name are provided by the user to their configured backend. |
| Does it collect health, financial, authentication, personal communications, location, or web history? | No health/financial/personal communications/location. It records YouTube watch sessions only on `youtube.com` after opt-in, not general web history. |
| Does it collect user activity? | Yes, limited to opted-in YouTube watch sessions (video ID, title/channel snapshot, timestamps, active watch duration) stored locally and optionally synced if the user signs in. |
| Is data sold or used for advertising? | No. Data is not sold, rented, or used for advertising/profiling/data brokering. |
| Is data used for purposes unrelated to the single purpose? | No. |
| Is data transferred to third parties? | Only to the self-hosted backend the user configures for optional Cloud Sync, or to a creator only after the viewer explicitly grants channel-specific access. |
| Data retention | Local history follows the user's retention setting; server-side `watch_sessions` title/channel snapshots older than `SNAPSHOT_MAX_AGE_DAYS` (default 30) are nulled by maintenance; users can delete local data, revoke grants, or delete their Cloud Sync account. |
| How does the user delete data? | Extension dashboard: delete sessions, clear all local data, revoke grants; API: `DELETE /api/auth/account` cascades synced sessions. |

> **TODO (human decision):** A human must re-check every privacy-practices answer against the final package, hosted privacy policy, and enabled deployment features before certifying the form to Chrome Web Store.
