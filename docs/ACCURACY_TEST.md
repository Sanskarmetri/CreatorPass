# Manual Accuracy Test Protocol (Real YouTube)

> **Status: not yet run.** The results table below is intentionally empty. Do not invent or estimate measurements. A human tester must record real stopwatch results on real YouTube.

## 1. Setup

1. Build the extension from the reviewed working tree and load the unpacked build (`apps/extension/dist`, or the contents of the packaged zip) in a clean Chrome profile.
2. Complete onboarding consent explicitly. Leave tracking settings at their defaults unless the case notes say otherwise: `trackingEnabled=true`, `trackShort=true`, `pauseWhenTabHidden=true`, `excludeAds=true`.
3. Use one external stopwatch (phone or separate device) and keep a note of the test date, Chrome version, extension version, OS/device, and network conditions.
4. Prepare **10 real YouTube videos** with a mix of:
   - normal 1x playback
   - at least one 1.25x, 1.5x, or 2x playback-rate case
   - at least one video with a pre-roll or mid-roll ad (do not skip the ad)
   - at least one case with tab switching / hiding the tab
   - at least one Shorts loop if available
5. For each case, start on a distinct video/page, run the case, then navigate away or pause/unload so the session is finalized. Wait up to ~5 seconds for the 5-second checkpoint if reading via the popup/dashboard.

## 2. Stopwatch Definition

`Real seconds` means **active playback wall time** as defined by CreatorPass:

- Start the stopwatch when the video begins actively playing.
- Stop/pause the stopwatch during manual pauses, buffering stalls, ads (because default `excludeAds=true` excludes them), and while the tab is hidden (because default `pauseWhenTabHidden=true` excludes hidden time). Resume it when active playback resumes.
- Do **not** scale the stopwatch by playback speed: at 2x, count real wall-clock seconds.
- If a case intentionally changes a setting (for example `pauseWhenTabHidden=false` or `excludeAds=false`), record that in **Notes** and adjust the expected stopwatch definition accordingly.

Then read the saved session's `activeWatchMs` from the extension (Popup, Dashboard, or JSON/CSV export) and compute:

- `Recorded seconds = activeWatchMs / 1000`
- `Difference = recorded seconds - real seconds` (positive means over-count, negative means under-count)

## 3. Results Table (Empty — Human Tester to Fill In)

| # | Video (URL or ID / description) | Settings / conditions | Real seconds | Recorded seconds | Difference (s) | Notes |
| :-: | :--- | :--- | ---: | ---: | ---: | :--- |
| 1 |  |  |  |  |  |  |
| 2 |  |  |  |  |  |  |
| 3 |  |  |  |  |  |  |
| 4 |  |  |  |  |  |  |
| 5 |  |  |  |  |  |  |
| 6 |  |  |  |  |  |  |
| 7 |  |  |  |  |  |  |
| 8 |  |  |  |  |  |  |
| 9 |  |  |  |  |  |  |
| 10 |  |  |  |  |  |  |

## 4. Sign-Off and TODOs

- Tester name: ______________________________
- Date / time: ______________________________
- Device / OS / Chrome / extension version: ______________________________

**TODO (human decision):** Define the acceptable real-world error tolerance for each scenario (including ads, buffering, tab switching, and 2x speed) and document whether any measured difference requires a code change.

**TODO (human decision):** Decide whether the current behavior where two tabs playing simultaneously are counted twice (see `docs/ACCURACY.md`) is acceptable or should be changed in a future task.
