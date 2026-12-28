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

    // Simulate laptop sleeping for 2 hours in one jump
    const done = tracker.finalize(2 * 60 * 60 * 1000);
    expect(done?.activeWatchMs).toBe(10_000);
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
