import { describe, expect, it } from 'vitest';
import { cleanYouTubeTitle, PlaybackTrackerStateMachine, parseYouTubeWatchUrl } from './tracker.js';
import type { TrackingSettings } from './types.js';

const ENABLED_SETTINGS: TrackingSettings = {
  trackingEnabled: true,
  trackShorts: true,
  pauseWhenTabHidden: true,
  excludeAds: true,
  retentionDays: 365,
  dateFormat: 'relative',
  compactMode: false,
};

describe('parseYouTubeWatchUrl', () => {
  it('parses standard watch and shorts URLs on YouTube domains only', () => {
    expect(parseYouTubeWatchUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toEqual({
      videoId: 'dQw4w9WgXcQ',
      contentType: 'video',
    });
    expect(parseYouTubeWatchUrl('https://m.youtube.com/shorts/abc123XYZ')).toEqual({
      videoId: 'abc123XYZ',
      contentType: 'short',
    });
    expect(parseYouTubeWatchUrl('https://www.youtube.com/results?search_query=react')).toBeNull();
    expect(parseYouTubeWatchUrl('https://example.com/watch?v=dQw4w9WgXcQ')).toBeNull();
  });
});

describe('PlaybackTrackerStateMachine', () => {
  it('records nothing before explicit opt-in consent', () => {
    const tracker = new PlaybackTrackerStateMachine({
      ...ENABLED_SETTINGS,
      trackingEnabled: false,
    });

    const nav = tracker.navigate('https://www.youtube.com/watch?v=abc123XYZ', 1000);
    expect(nav.startedSessionId).toBeNull();
    tracker.setPlaybackSignals({ isPlaying: true }, 2000);
    expect(tracker.finalize(10_000)).toBeNull();
  });

  it('tracks active playback while excluding pauses, buffering, hidden tabs, and ads', () => {
    let seq = 0;
    const tracker = new PlaybackTrackerStateMachine(ENABLED_SETTINGS, () => `sess-${++seq}`);

    tracker.navigate('https://www.youtube.com/watch?v=vid123456', 0, {
      title: 'Intro Video',
      channelName: 'Creator One',
      channelKey: '@CreatorOne',
      videoDurationSec: 600,
    });

    // Playing normally for 5s
    tracker.setPlaybackSignals({ isPlaying: true }, 0);
    tracker.tick(5000);

    // Ad plays for 4s -> excluded
    tracker.setPlaybackSignals({ isAdShowing: true }, 5000);
    tracker.tick(9000);

    // Ad ends, buffering for 3s -> excluded
    tracker.setPlaybackSignals({ isAdShowing: false, isBuffering: true }, 9000);
    tracker.tick(12_000);

    // Tab hidden for 5s -> excluded
    tracker.setPlaybackSignals({ isBuffering: false, isTabHidden: true }, 12_000);
    tracker.tick(17_000);

    // Tab visible again, plays at 2x speed for 3s -> +3s activeWatchMs, +6s mediaProgressMs
    tracker.setPlaybackSignals({ isTabHidden: false, playbackRate: 2 }, 17_000);
    const done = tracker.finalize(20_000);

    expect(done).not.toBeNull();
    expect(done?.id).toBe('sess-1');
    expect(done?.activeWatchMs).toBe(8000);
    expect(done?.mediaProgressMs).toBe(11_000);
    expect(done?.isDemoData).toBe(false);
  });

  it('prevents duplicate sessions on repeated SPA events for the same video and splits on video change', () => {
    let seq = 0;
    const tracker = new PlaybackTrackerStateMachine(ENABLED_SETTINGS, () => `sess-${++seq}`);

    const first = tracker.navigate('https://www.youtube.com/watch?v=videoAAA11', 0);
    expect(first.startedSessionId).toBe('sess-1');
    tracker.setPlaybackSignals({ isPlaying: true }, 0);
    tracker.tick(3000);

    // Duplicate SPA event for same video must reuse sess-1
    const dup = tracker.navigate('https://www.youtube.com/watch?v=videoAAA11&t=3s', 3000, {
      title: 'Updated Title',
    });
    expect(dup.finalized).toBeNull();
    expect(dup.startedSessionId).toBe('sess-1');

    // Navigate to Video B -> finalizes sess-1 and starts sess-2
    const next = tracker.navigate('https://www.youtube.com/watch?v=videoBBB22', 6000);
    expect(next.finalized?.id).toBe('sess-1');
    expect(next.finalized?.activeWatchMs).toBe(6000);
    expect(next.finalized?.title).toBe('Updated Title');
    expect(next.startedSessionId).toBe('sess-2');
  });

  it('clamps huge clock jumps caused by OS sleep', () => {
    const tracker = new PlaybackTrackerStateMachine(ENABLED_SETTINGS, () => 'sess-sleep');
    tracker.navigate('https://www.youtube.com/watch?v=videoSleep1', 0);
    tracker.setPlaybackSignals({ isPlaying: true }, 0);

    // Simulate laptop sleeping for 2 hours in one jump; no active playback was observed.
    const done = tracker.finalize(2 * 60 * 60 * 1000);
    expect(done).toBeNull();
  });

  it('ignores sessions shorter than 1 second and Shorts when trackShorts is false', () => {
    const tracker = new PlaybackTrackerStateMachine({
      ...ENABLED_SETTINGS,
      trackShorts: false,
    });

    const shortNav = tracker.navigate('https://www.youtube.com/shorts/short1234', 0);
    expect(shortNav.startedSessionId).toBeNull();

    tracker.navigate('https://www.youtube.com/watch?v=quickSkip1', 1000);
    tracker.setPlaybackSignals({ isPlaying: true }, 1000);
    expect(tracker.finalize(1500)).toBeNull();
  });

  it('strips YouTube notification counts from titles and protects official oEmbed metadata from fallback overwrites', () => {
    expect(cleanYouTubeTitle('(1) Building CreatorPass - YouTube')).toBe('Building CreatorPass');
    expect(cleanYouTubeTitle('(12+) TypeScript Tips - YouTube')).toBe('TypeScript Tips');

    const tracker = new PlaybackTrackerStateMachine(ENABLED_SETTINGS, () => 'sess-clean');
    tracker.navigate('https://www.youtube.com/watch?v=cleanVid1', 0, {
      title: '(2) Building CreatorPass - YouTube',
      channelName: 'CreatorPass',
    });
    tracker.setPlaybackSignals({ isPlaying: true }, 0);
    tracker.updateMetadata({
      title: 'Building CreatorPass',
      channelName: 'CreatorPass Official',
      isOfficial: true,
    });
    // Late fallback update with notification count must not overwrite official title
    tracker.updateMetadata({
      title: '(3) Building CreatorPass - YouTube',
      channelName: 'Fallback',
      isOfficial: false,
    });

    const done = tracker.finalize(2500);
    expect(done?.title).toBe('Building CreatorPass');
    expect(done?.channelName).toBe('CreatorPass Official');
  });
});

class FakeClock {
  nowMs = 0;

  advance(ms: number, onStep: (nowMs: number) => void, stepMs = 1000): void {
    const target = this.nowMs + ms;
    while (this.nowMs < target) {
      this.nowMs = Math.min(target, this.nowMs + stepMs);
      onStep(this.nowMs);
    }
  }
}

function runFor(
  tracker: PlaybackTrackerStateMachine,
  clock: FakeClock,
  durationMs: number,
): void {
  clock.advance(durationMs, (nowMs) => tracker.tick(nowMs));
}

function expectWithinOneSecond(actual: number | undefined, expectedMs: number): void {
  expect(actual).toBeDefined();
  expect(Math.abs((actual ?? 0) - expectedMs)).toBeLessThanOrEqual(1000);
}

describe('PlaybackTrackerStateMachine accuracy with a fake clock', () => {
  function startPlaying(
    settings: TrackingSettings = ENABLED_SETTINGS,
    videoId = 'videoAcc001',
  ): { tracker: PlaybackTrackerStateMachine; clock: FakeClock } {
    const clock = new FakeClock();
    const tracker = new PlaybackTrackerStateMachine(settings, () => 'sess-acc');
    tracker.navigate(`https://www.youtube.com/watch?v=${videoId}`, clock.nowMs, {
      title: 'Accuracy Test Video',
      channelName: 'Accuracy Creator',
      channelKey: '@AccuracyCreator',
      videoDurationSec: 600,
    });
    tracker.setPlaybackSignals({ isPlaying: true }, clock.nowMs);
    return { tracker, clock };
  }

  it('matches wall time during 1x playback', () => {
    const { tracker, clock } = startPlaying();
    runFor(tracker, clock, 10_000);
    const done = tracker.finalize(clock.nowMs);
    expectWithinOneSecond(done?.activeWatchMs, 10_000);
    expectWithinOneSecond(done?.mediaProgressMs, 10_000);
  });

  it('counts wall time rather than media time during 2x playback', () => {
    const { tracker, clock } = startPlaying();
    tracker.setPlaybackSignals({ playbackRate: 2 }, clock.nowMs);
    runFor(tracker, clock, 10_000);
    const done = tracker.finalize(clock.nowMs);
    expectWithinOneSecond(done?.activeWatchMs, 10_000);
    expectWithinOneSecond(done?.mediaProgressMs, 20_000);
    expect(done?.playbackRateAvg).toBeCloseTo(1.5, 1);
  });

  it('excludes time while paused and resumes accurately', () => {
    const { tracker, clock } = startPlaying();
    runFor(tracker, clock, 4000);
    tracker.setPlaybackSignals({ isPlaying: false }, clock.nowMs);
    runFor(tracker, clock, 3000);
    tracker.setPlaybackSignals({ isPlaying: true }, clock.nowMs);
    runFor(tracker, clock, 5000);
    const done = tracker.finalize(clock.nowMs);
    expectWithinOneSecond(done?.activeWatchMs, 9000);
  });

  it('excludes time while buffering', () => {
    const { tracker, clock } = startPlaying();
    runFor(tracker, clock, 3000);
    tracker.setPlaybackSignals({ isBuffering: true }, clock.nowMs);
    runFor(tracker, clock, 4000);
    tracker.setPlaybackSignals({ isBuffering: false }, clock.nowMs);
    runFor(tracker, clock, 2000);
    const done = tracker.finalize(clock.nowMs);
    expectWithinOneSecond(done?.activeWatchMs, 5000);
  });

  it('excludes hidden-tab time when pauseWhenTabHidden is on', () => {
    const { tracker, clock } = startPlaying({ ...ENABLED_SETTINGS, pauseWhenTabHidden: true });
    runFor(tracker, clock, 2000);
    tracker.setPlaybackSignals({ isTabHidden: true }, clock.nowMs);
    runFor(tracker, clock, 4000);
    tracker.setPlaybackSignals({ isTabHidden: false }, clock.nowMs);
    runFor(tracker, clock, 3000);
    const done = tracker.finalize(clock.nowMs);
    expectWithinOneSecond(done?.activeWatchMs, 5000);
  });

  it('counts hidden-tab time when pauseWhenTabHidden is off', () => {
    const { tracker, clock } = startPlaying({ ...ENABLED_SETTINGS, pauseWhenTabHidden: false });
    runFor(tracker, clock, 2000);
    tracker.setPlaybackSignals({ isTabHidden: true }, clock.nowMs);
    runFor(tracker, clock, 4000);
    tracker.setPlaybackSignals({ isTabHidden: false }, clock.nowMs);
    runFor(tracker, clock, 3000);
    const done = tracker.finalize(clock.nowMs);
    expectWithinOneSecond(done?.activeWatchMs, 9000);
  });

  it('excludes ad time when excludeAds is on', () => {
    const { tracker, clock } = startPlaying({ ...ENABLED_SETTINGS, excludeAds: true });
    runFor(tracker, clock, 2000);
    tracker.setPlaybackSignals({ isAdShowing: true }, clock.nowMs);
    runFor(tracker, clock, 4000);
    tracker.setPlaybackSignals({ isAdShowing: false }, clock.nowMs);
    runFor(tracker, clock, 3000);
    const done = tracker.finalize(clock.nowMs);
    expectWithinOneSecond(done?.activeWatchMs, 5000);
  });

  it('counts ad time when excludeAds is off', () => {
    const { tracker, clock } = startPlaying({ ...ENABLED_SETTINGS, excludeAds: false });
    runFor(tracker, clock, 2000);
    tracker.setPlaybackSignals({ isAdShowing: true }, clock.nowMs);
    runFor(tracker, clock, 4000);
    tracker.setPlaybackSignals({ isAdShowing: false }, clock.nowMs);
    runFor(tracker, clock, 3000);
    const done = tracker.finalize(clock.nowMs);
    expectWithinOneSecond(done?.activeWatchMs, 9000);
  });

  it('excludes a 5-minute computer sleep gap while preserving playback before and after', () => {
    const { tracker, clock } = startPlaying();
    runFor(tracker, clock, 5000);
    // No ticks happen while the machine sleeps for 5 minutes.
    clock.nowMs += 5 * 60 * 1000;
    tracker.setPlaybackSignals({ isPlaying: true }, clock.nowMs);
    runFor(tracker, clock, 5000);
    const done = tracker.finalize(clock.nowMs);
    expectWithinOneSecond(done?.activeWatchMs, 10_000);
    expect(done?.endedAt).toBe(new Date(clock.nowMs).toISOString());
  });

  it('keeps a Shorts loop as one continuous session with wall-time accuracy', () => {
    const clock = new FakeClock();
    const tracker = new PlaybackTrackerStateMachine(ENABLED_SETTINGS, () => 'sess-short');
    const loopUrl = 'https://www.youtube.com/shorts/shortLoop1';
    tracker.navigate(loopUrl, clock.nowMs, {
      title: 'Looping Short',
      channelName: 'Shorts Creator',
      channelKey: '@ShortsCreator',
      videoDurationSec: 30,
    });
    tracker.setPlaybackSignals({ isPlaying: true }, clock.nowMs);
    runFor(tracker, clock, 5000);

    // YouTube replaces/loops media in place; the URL stays the same Short.
    tracker.setPlaybackSignals({ isPlaying: false }, clock.nowMs);
    const loopNav = tracker.navigate(loopUrl, clock.nowMs);
    tracker.setPlaybackSignals({ isPlaying: true }, clock.nowMs);
    expect(loopNav.finalized).toBeNull();
    expect(loopNav.startedSessionId).toBe('sess-short');

    runFor(tracker, clock, 5000);
    const done = tracker.finalize(clock.nowMs);
    expect(done?.contentType).toBe('short');
    expectWithinOneSecond(done?.activeWatchMs, 10_000);
  });
});
