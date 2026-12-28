# CreatorPass Demo & Screenshots

All screenshots below were captured directly from the built React dashboard (`apps/web`) displaying the labeled **Sample Demo Data** preview.

## 1. Overview (Personal Analytics & Daily Watch Time)
![CreatorPass Overview](./screenshots/overview.png)

## 2. Channels (Creator Distribution & Channel Reports)
![CreatorPass Channels](./screenshots/channels.png)

## 3. Privacy & Permissions (Tracking Toggles & Channel-Specific Sharing Preview)
![CreatorPass Privacy and Permissions](./screenshots/privacy.png)

## 4. Creator Portal (Verified Channel Ownership & Consented Insights)
![CreatorPass Creator Portal](./screenshots/creator-portal.png)

---

## Live Demo Walkthrough

1. **Local Extension Mode:** Load `apps/extension/dist` in `chrome://extensions`, click **Agree & Enable Tracking** on the onboarding page, watch any YouTube video, and click **Open Full Dashboard** in the CreatorPass popup.
2. **Standalone Web Preview:** Run `npm run dev` and open `http://127.0.0.1:5179/` to explore all pages with labeled sample data.
3. **Optional Cloud Sync & Creator Sharing:** Start PostgreSQL (`docker compose up -d`) and the API (`npm run dev:api`), create an account in **Settings**, sync your real sessions, and test channel-specific grants in **Privacy & Permissions**.
