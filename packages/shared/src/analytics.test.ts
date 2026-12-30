import { describe, expect, it } from 'vitest';
import {
  aggregateByChannel,
  aggregateByVideo,
  aggregateDailySeries,
  aggregateMonthlyReports,
  computeOverviewStats,
  filterSessions,
  formatClockDuration,
  formatDuration,
} from './analytics.js';
import type { WatchSession } from './types.js';

const sampleSessions: WatchSession[] = [
  {
    id: 's1',
    videoId: 'vid-1',
    channelKey: 'ch-1',
    title: 'Systems Architecture Deep Dive',
    channelName: 'ByteCraft',
    category: 'Engineering',
    contentType: 'video',
    startedAt: '2026-11-10T10:00:00.000Z',
    endedAt: '2026-11-10T10:30:00.000Z',
    activeWatchMs: 30 * 60 * 1000,
    mediaProgressMs: 30 * 60 * 1000,
    videoDurationSec: 1800,
    playbackRateAvg: 1,
    status: 'completed',
    isDemoData: true,
  },
  {
    id: 's2',
    videoId: 'vid-2',
    channelKey: 'ch-2',
    title: 'Quick CSS Grid Trick',
    channelName: 'DesignPulse',
    category: 'Design',
    contentType: 'short',
    startedAt: '2026-12-01T14:00:00.000Z',
    endedAt: '2026-12-01T14:01:00.000Z',
    activeWatchMs: 60 * 1000,
    mediaProgressMs: 60 * 1000,
    videoDurationSec: 60,
    playbackRateAvg: 1,
    status: 'completed',
    isDemoData: true,
  },
  {
    id: 's3',
    videoId: 'vid-1',
    channelKey: 'ch-1',
    title: 'Systems Architecture Deep Dive',
    channelName: 'ByteCraft',
    category: 'Engineering',
    contentType: 'video',
    startedAt: '2026-12-01T18:00:00.000Z',
    endedAt: '2026-12-01T18:15:00.000Z',
    activeWatchMs: 15 * 60 * 1000,
    mediaProgressMs: 15 * 60 * 1000,
    videoDurationSec: 1800,
    playbackRateAvg: 1,
    status: 'completed',
    isDemoData: true,
  },
];

describe('duration formatting', () => {
  it('formats ms concisely across hours, minutes, and seconds', () => {
    expect(formatDuration(45_000)).toBe('45s');
    expect(formatDuration(5 * 60_000 + 12_000)).toBe('5m 12s');
    expect(formatDuration(45 * 60_000)).toBe('45m');
    expect(formatDuration(2 * 3600_000 + 15 * 60_000)).toBe('2h 15m');
  });

  it('formats clock durations with leading zeros', () => {
    expect(formatClockDuration(65)).toBe('1:05');
    expect(formatClockDuration(3665)).toBe('1:01:05');
  });
});

describe('analytics aggregations', () => {
  it('computes overview stats accurately', () => {
    const overview = computeOverviewStats(sampleSessions);
    expect(overview.totalWatchMs).toBe(46 * 60 * 1000);
    expect(overview.totalSessions).toBe(3);
    expect(overview.uniqueVideos).toBe(2);
    expect(overview.uniqueChannels).toBe(2);
    expect(overview.topCategory).toBe('Engineering');
  });

  it('aggregates channels and videos sorted by watch time', () => {
    const channels = aggregateByChannel(sampleSessions);
    expect(channels).toHaveLength(2);
    expect(channels[0]?.channelName).toBe('ByteCraft');
    expect(channels[0]?.totalWatchMs).toBe(45 * 60 * 1000);

    const videos = aggregateByVideo(sampleSessions);
    expect(videos).toHaveLength(2);
    expect(videos[0]?.videoId).toBe('vid-1');
    expect(videos[0]?.sessionCount).toBe(2);
  });

  it('aggregates daily series and monthly reports with month-over-month deltas', () => {
    const daily = aggregateDailySeries(sampleSessions);
    expect(daily).toHaveLength(2);
    expect(daily[1]?.videosMinutes).toBe(15);
    expect(daily[1]?.shortsMinutes).toBe(1);

    const monthly = aggregateMonthlyReports(sampleSessions);
    expect(monthly).toHaveLength(2);
    expect(monthly[0]?.monthKey).toBe('2026-12');
    expect(monthly[0]?.deltaFromPreviousPct).toBe(-46.7);
    expect(monthly[1]?.deltaFromPreviousPct).toBeNull();
  });

  it('filters sessions by query, type, and date range', () => {
    expect(filterSessions(sampleSessions, { contentType: 'short' })).toHaveLength(1);
    expect(filterSessions(sampleSessions, { query: 'architecture' })).toHaveLength(2);
    expect(filterSessions(sampleSessions, { fromDate: '2026-12-01' })).toHaveLength(2);
  });

  it('handles missing title and channel snapshots with stable fallbacks', () => {
    const scrubbed: WatchSession[] = [
      {
        ...sampleSessions[0]!,
        videoId: 'vidMissing1',
        title: null,
        channelName: null,
      },
    ];

    expect(aggregateByVideo(scrubbed)[0]?.title).toBe('Title unavailable (vidMissing1)');
    expect(aggregateByChannel(scrubbed)[0]?.channelName).toBe('Unknown channel');
    expect(filterSessions(scrubbed, { query: 'vidMissing1' })).toHaveLength(1);
  });
});
