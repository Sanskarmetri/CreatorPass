import { describe, expect, it } from 'vitest';
import { computeRetentionCutoffIso, escapeCsvCell, sessionsToCsv, sessionsToJson } from './export.js';
import type { WatchSession } from './types.js';

const sample: WatchSession[] = [
  {
    id: 's1',
    videoId: 'vid123456',
    channelKey: '@TestChannel',
    title: '=SUM(A1:A2), "Quoted" Title',
    channelName: 'Test, Channel',
    category: 'Engineering',
    contentType: 'video',
    startedAt: '2026-12-10T10:00:00.000Z',
    endedAt: '2026-12-10T10:05:00.000Z',
    activeWatchMs: 300_000,
    mediaProgressMs: 300_000,
    videoDurationSec: 600,
    playbackRateAvg: 1,
    status: 'completed',
    isDemoData: false,
  },
];

describe('export and retention helpers', () => {
  it('escapes quotes, commas, and neutralizes spreadsheet formulas in CSV', () => {
    expect(escapeCsvCell('=1+1')).toBe("'=1+1");
    expect(escapeCsvCell('Hello, "World"')).toBe('"Hello, ""World"""');

    const csv = sessionsToCsv(sample);
    const lines = csv.split('\n');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain('"\'=SUM(A1:A2), ""Quoted"" Title"');
    expect(lines[1]).toContain('"Test, Channel"');
    expect(lines[1]).toContain(',300,600,');
  });

  it('produces valid structured JSON export and retention cutoff dates', () => {
    const parsed = JSON.parse(sessionsToJson(sample, false)) as {
      sessionCount: number;
      isDemoData: boolean;
      sessions: WatchSession[];
    };
    expect(parsed.sessionCount).toBe(1);
    expect(parsed.isDemoData).toBe(false);
    expect(parsed.sessions[0]?.id).toBe('s1');

    const now = Date.UTC(2026, 11, 18, 0, 0, 0);
    expect(computeRetentionCutoffIso(30, now)).toBe('2026-11-18T00:00:00.000Z');
  });

  it('exports a fallback title with the video ID when the snapshot is missing', () => {
    const missing = [
      {
        ...sample[0]!,
        videoId: 'vidMissing1',
        title: null,
        channelName: null,
      },
    ];

    const csv = sessionsToCsv(missing);
    expect(csv).toContain('Title unavailable (vidMissing1)');
    expect(csv).toContain('Unknown channel');

    const parsed = JSON.parse(sessionsToJson(missing, false)) as {
      sessions: WatchSession[];
    };
    expect(parsed.sessions[0]?.title).toBe('Title unavailable (vidMissing1)');
    expect(parsed.sessions[0]?.channelName).toBe('Unknown channel');
  });
});
