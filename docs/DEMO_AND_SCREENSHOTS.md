# CreatorPass Demo & Screenshots

All screenshots below were captured directly from the running React dashboard (`apps/web` via `npm run dev`, viewport **1360×900**) displaying the labeled **Sample Demo Data** preview. The dashboard and extension use a light red-and-white palette: white pages and cards, a `#F9F9F9` sidebar, dark `#0F0F0F` / `#606060` text, `#CC0000` primary actions, and bright `#FF0000` chart bars and progress indicators, with readable green, amber, and red status states. Charts retain axis labels, titles, and tooltips and use a red-first plus neutral-grey series palette. The Creator Portal screenshot shows the default gated state (**Preview, not enabled**) because `CREATOR_SHARING_ENABLED` defaults to `false`.

## 1. Overview (Personal Analytics & Daily Watch Time)
![CreatorPass Overview](./screenshots/overview.png)

## 2. Channels (Creator Distribution & Channel Reports)
![CreatorPass Channels](./screenshots/channels.png)

## 3. Privacy & Permissions (Tracking Toggles & Channel-Specific Sharing Preview)
![CreatorPass Privacy and Permissions](./screenshots/privacy.png)

## 4. Creator Portal (Gated Preview — Not Enabled by Default)
![CreatorPass Creator Portal](./screenshots/creator-portal.png)

> **Note:** The standalone web preview still uses **Sample Demo Data** and does not connect to a live API unless the optional Cloud Sync API is configured in Settings. The screenshots are UI documentation only; Creator sharing remains a policy-gated preview.

---

## Live Demo Walkthrough

1. **Local Extension Mode:** Load `apps/extension/dist` in `chrome://extensions`, click **Agree & Enable Tracking** on the onboarding page, watch any YouTube video, and click **Open Full Dashboard** in the CreatorPass popup.
2. **Standalone Web Preview:** Run `npm run dev` and open `http://127.0.0.1:5179/` to explore all pages with labeled sample data.
3. **Optional Cloud Sync & Creator Sharing:** Start PostgreSQL (`docker compose up -d`) and the API (`npm run dev:api`), create an account in **Settings**, sync your real sessions, and test channel-specific grants in **Privacy & Permissions**.
