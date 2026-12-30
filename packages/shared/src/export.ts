import { formatChannelName, formatVideoTitle, type WatchSession } from './types.js';

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

/** Escape a single CSV cell per RFC 4180 and neutralize spreadsheet formula injection. */
export function escapeCsvCell(value: string | number | boolean | undefined | null): string {
  const raw = value === undefined || value === null ? '' : String(value);
  const safe = FORMULA_PREFIX.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/** Serialize watch sessions into an RFC 4180 CSV string. */
export function sessionsToCsv(sessions: readonly WatchSession[]): string {
  const headers = [
    'id',
    'videoId',
    'title',
    'channelName',
    'channelKey',
    'contentType',
    'category',
    'startedAt',
    'endedAt',
    'activeWatchSeconds',
    'videoDurationSec',
    'playbackRateAvg',
    'status',
    'isDemoData',
  ];

  const rows = sessions.map((s) =>
    [
      s.id,
      s.videoId,
      formatVideoTitle(s.title, s.videoId),
      formatChannelName(s.channelName),
      s.channelKey,
      s.contentType,
      s.category,
      s.startedAt,
      s.endedAt,
      Math.round(s.activeWatchMs / 1000),
      s.videoDurationSec,
      s.playbackRateAvg,
      s.status,
      s.isDemoData,
    ]
      .map(escapeCsvCell)
      .join(','),
  );

  return [headers.join(','), ...rows].join('\n');
}

/** Serialize watch sessions into a structured JSON backup string. */
export function sessionsToJson(
  sessions: readonly WatchSession[],
  isDemoData: boolean,
): string {
  return JSON.stringify(
    {
      schemaVersion: '1.0.0',
      exportedAt: new Date().toISOString(),
      isDemoData,
      sessionCount: sessions.length,
      sessions: sessions.map((s) => ({
        ...s,
        title: formatVideoTitle(s.title, s.videoId),
        channelName: formatChannelName(s.channelName),
      })),
    },
    null,
    2,
  );
}

/** Return the ISO cutoff string for pruning sessions older than `retentionDays`. */
export function computeRetentionCutoffIso(
  retentionDays: number,
  nowMs: number = Date.now(),
): string {
  const safeDays = Math.max(1, retentionDays);
  return new Date(nowMs - safeDays * 24 * 60 * 60 * 1000).toISOString();
}
