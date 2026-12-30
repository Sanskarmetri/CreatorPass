# CreatorPass Watch-Time Accuracy

This document describes how active watch time is measured and what the current tests cover. It does **not** claim that real-world YouTube accuracy has been manually validated yet; see the empty manual protocol in [docs/ACCURACY_TEST.md](./ACCURACY_TEST.md).

## 1. Measurement Model

- `activeWatchMs` is intended to measure **wall-clock seconds while the video is actively playing**, not media-time progress. At 2x speed, 10 wall-clock seconds of playback add 10 seconds to `activeWatchMs` (while `mediaProgressMs` grows about twice as fast).
- Time is excluded while paused, buffering, an ad is showing (when `excludeAds` is on), the tab is hidden (when `pauseWhenTabHidden` is on), or tracking consent is off.
- The content script samples playback state on media/player events and on a 5-second heartbeat, and also checkpoints when pausing, navigating, hiding the tab, or unloading.
- Clock gaps larger than `MAX_TICK_DELTA_MS` (10 seconds) are treated as OS sleep/throttling and excluded entirely so a sleeping laptop cannot be logged as watch time.
- Shorts loops on the same Short URL remain one continuous session rather than starting a duplicate session.
- Only sessions with at least `MIN_RECORDABLE_WATCH_MS` (1 second) are saved.

## 2. Automated Unit Coverage (Fake Clock)

`packages/shared/src/tracker.test.ts` uses a deterministic fake clock that ticks in 1-second steps. Each scenario asserts `activeWatchMs` is within 1 second of the expected wall time:

- 1x playback
- 2x playback (wall time, not media progress)
- pause and resume
- buffering
- tab hidden with `pauseWhenTabHidden` on and off
- ad playing with `excludeAds` on and off
- 5-minute computer sleep gap with playback before and after
- Shorts loop

## 3. Automated Browser Coverage (Playwright)

`apps/extension/e2e/accuracy.spec.ts` launches the built MV3 extension in Chromium, serves a local mock YouTube watch page, and plays a real local HTML5 `<video>` fixture (`apps/extension/e2e/fixtures/mock-video.webm`). No real YouTube network requests are made.

- **Single-tab scenario:** ~2.0s at 1x, ~1.2s paused, ~2.0s at 2x, ~1.5s with the tab hidden while playing, then ~0.8s visible at 2x. Expected active wall time is ~4.8s; the saved session must be within 1.5 seconds of that expected time.
- **Hidden-tab simulation:** headless Chromium reports all pages as visible, so the test patches `document.visibilityState` in the content script's isolated world via CDP and dispatches `visibilitychange`. This simulates the tab-hide event without changing extension behavior.
- **Two-tabs scenario:** two tabs play two different mock videos simultaneously for ~2.0s. Each tab runs its own `PlaybackTrackerStateMachine` and saves its own session. **Current behavior: concurrent playback is counted twice** (once per tab), so the combined active time is ~4.0s. This behavior is intentionally documented as-is and was not changed.

## 4. Known Limits / Not Yet Measured

- Real YouTube SPA edge cases, live streams/premiere playback, picture-in-picture, background audio-only playback, and rapid seek/rate changes are not fully characterized by the local mock page.
- The automated test uses a short looping WebM fixture and simulated visibility; manual stopwatch validation on real YouTube is still required.
- **TODO (human):** Confirm whether counting two simultaneously playing tabs twice is acceptable or should be changed to a single-active-tab policy in a future task.
- **TODO (human):** Record and review the manual results in [docs/ACCURACY_TEST.md](./ACCURACY_TEST.md) before claiming real-world accuracy.
