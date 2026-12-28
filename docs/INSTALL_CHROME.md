# Installing CreatorPass in Google Chrome (Free Local Setup)

You do **not** need to pay Google's $5 Chrome Web Store developer registration fee to run or use CreatorPass on your Mac. Chrome lets you load extensions locally for free using **Developer mode**.

## Prerequisites
- Node.js 20+ (verified with Node `v26.10.0`)
- Google Chrome

## Step 1: Build the Extension

From the `CreatorPass` project folder:

```bash
npm install
npm run build
```

This creates the ready-to-load Chrome extension inside:
`apps/extension/dist`

## Step 2: Load into Chrome

1. Open Google Chrome and visit `chrome://extensions` in the address bar.
2. Turn on **Developer mode** using the toggle in the top-right corner.
3. Click **Load unpacked** (top-left).
4. Select the folder:
   `/Users/sanskarmetri/Documents/CreatorPass/apps/extension/dist`

## Step 3: Enable Tracking & View Your Dashboard

1. CreatorPass opens the **Privacy & Consent** tab automatically on install.
2. Read the disclosure and click **Agree & Enable Tracking**.
3. Watch any video on `https://www.youtube.com`.
4. Click the **CreatorPass** icon in Chrome's toolbar to see live totals, or click **Open Full Dashboard** to explore all analytics pages.

## Updating After Code Changes

Whenever you rebuild (`npm run build`), open `chrome://extensions` and click the **Reload (↻)** icon on the CreatorPass card.
