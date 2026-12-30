# Creator Sharing Policy Review Checklist

> **Status: not reviewed, not approved.** This checklist is an engineering reminder for a human reviewer. Nothing in this repository or its tests constitutes legal advice, a policy approval, or a completed Google/YouTube review. Creator sharing remains gated off by default (`CREATOR_SHARING_ENABLED=false`) until a human completes and signs off this document.

## 1. YouTube API Services Developer Policies

- [ ] Confirm derived-metrics rules for creator analytics (including whether watch-time totals, session counts, and per-video rows are permitted derived metrics).
- [ ] Confirm the `SNAPSHOT_MAX_AGE_DAYS` data-retention delete flow (default 30 days) removes stored title and channel-name snapshots and check whether any other stored YouTube metadata must be deleted or refreshed.
- [ ] Confirm viewer consent language, grant scope descriptions (`aggregate_only` vs `session_summary`), and revocation/audit behavior satisfy YouTube API Services user-consent requirements.
- [ ] Confirm minimum-viewer suppression (`CREATOR_MIN_VIEWERS`, default 5) and per-video suppression are sufficient to prevent re-identification or unintended disclosure.
- [ ] Confirm the developer/operator has reviewed applicable YouTube API Services Developer Policies and Terms of Service for this deployment.

## 2. Google OAuth Sensitive Scope Verification

- [ ] Confirm `youtube.readonly` is the minimum required scope and that `channels.list?mine=true` is the only YouTube Data API call needed for channel-ownership verification.
- [ ] Confirm the OAuth consent screen, app registration, scopes, authorized domains, and branding are configured in Google Cloud for the production deployment.
- [ ] Complete and submit Google OAuth sensitive-scope verification if required (not submitted by this repository).
- [ ] Prepare the verification demo video and confirm it shows the OAuth consent flow, scope use, and creator verification flow.
- [ ] Confirm no OAuth access tokens are stored server-side; only the resulting verified creator profile is persisted.

## 3. Privacy Policy

- [ ] Confirm `PRIVACY.md` accurately describes creator sharing, minimum-viewer suppression, server-side snapshot scrubbing, local IndexedDB retention, exports, and deletion.
- [ ] Publish the privacy policy at a stable public URL for Chrome Web Store and Google OAuth verification.
- [ ] Confirm the policy names the data controller/operator, contact method, retention periods, and user rights process.
- [ ] Confirm the policy does not claim legal compliance or approval before human legal/policy review.

## 4. Data Deletion Process

- [ ] Document the user-facing process for deleting local data, revoking creator grants, and deleting a Cloud Sync account (including cascade behavior).
- [ ] Document the operator process for handling YouTube/Google data-deletion requests and verifying deletion of server-side snapshots and shared analytics data.
- [ ] Confirm audit logs have an appropriate retention/deletion policy and do not retain unnecessary personal data.
- [ ] Confirm a human owner and response timeline exist for deletion and privacy requests.

## 5. Sign-Off (Human Only)

- [ ] Reviewed and approved by a human policy/legal owner.

Reviewed by (name / role): ______________________________

Date: ______________________________

Scope / deployment reviewed: ______________________________

Sign-off notes: ______________________________

> TODO (human decision): Do not enable `CREATOR_SHARING_ENABLED=true` until every applicable item above is checked and this sign-off is completed by a human. This document is intentionally left unchecked and unsigned.
