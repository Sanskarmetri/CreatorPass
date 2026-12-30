import { cleanYouTubeTitle } from './tracker.js';
import {
  CHANNEL_UNAVAILABLE_LABEL,
  formatChannelName,
  formatVideoTitle,
  type ChannelSummary,
  type DailyViewingPoint,
  type MonthlyReportSummary,
  type OverviewStats,
  type SessionFilter,
  type VideoSummary,
  type WatchSession,
} from './types.js';

/** Format milliseconds into concise human-readable duration (e.g., "4h 18m" or "12m 30s"). */
export function formatDuration(ms: number): string {
  const safeMs = Math.max(0, Math.round(ms));
  const totalSeconds = Math.floor(safeMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  if (minutes > 0) {
    return seconds > 0 && minutes < 10 ? `${minutes}m ${seconds}s` : `${minutes}m`;
  }
  return `${seconds}s`;
}

/** Format seconds into clock notation (e.g., "14:05" or "1:02:09"). */
export function formatClockDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const pad = (n: number) => n.toString().padStart(2, '0');

  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${minutes}:${pad(seconds)}`;
}

/** Filter watch sessions by search query, channel, content type, and inclusive date range. */
export function filterSessions(
  sessions: readonly WatchSession[],
  filter: SessionFilter,
): WatchSession[] {
  const normalizedQuery = filter.query?.trim().toLowerCase() ?? '';

  return sessions.filter((session) => {
    if (filter.contentType && filter.contentType !== 'all') {
      if (session.contentType !== filter.contentType) return false;
    }
    if (filter.channelKey && filter.channelKey !== 'all') {
      if (session.channelKey !== filter.channelKey) return false;
    }
    const dayKey = session.startedAt.slice(0, 10);
    if (filter.fromDate && dayKey < filter.fromDate) return false;
    if (filter.toDate && dayKey > filter.toDate) return false;

    if (normalizedQuery) {
      const haystack =
        `${formatVideoTitle(session.title, session.videoId)} ${formatChannelName(session.channelName)} ${session.category}`.toLowerCase();
      if (!haystack.includes(normalizedQuery)) return false;
    }
    return true;
  });
}

/** Compute headline summary metrics across a set of watch sessions. */
export function computeOverviewStats(sessions: readonly WatchSession[]): OverviewStats {
  if (sessions.length === 0) {
    return {
      totalWatchMs: 0,
      totalSessions: 0,
      uniqueVideos: 0,
      uniqueChannels: 0,
      avgSessionMs: 0,
      topCategory: 'None',
    };
  }

  let totalWatchMs = 0;
  const videoIds = new Set<string>();
  const channelKeys = new Set<string>();
  const categoryTotals = new Map<string, number>();

  for (const s of sessions) {
    totalWatchMs += s.activeWatchMs;
    videoIds.add(s.videoId);
    channelKeys.add(s.channelKey);
    categoryTotals.set(s.category, (categoryTotals.get(s.category) ?? 0) + s.activeWatchMs);
  }

  let topCategory = 'General';
  let topCategoryMs = -1;
  for (const [cat, ms] of categoryTotals.entries()) {
    if (ms > topCategoryMs) {
      topCategory = cat;
      topCategoryMs = ms;
    }
  }

  return {
    totalWatchMs,
    totalSessions: sessions.length,
    uniqueVideos: videoIds.size,
    uniqueChannels: channelKeys.size,
    avgSessionMs: Math.round(totalWatchMs / sessions.length),
    topCategory,
  };
}

/** Aggregate sessions by creator channel, sorted descending by watch time. */
export function aggregateByChannel(sessions: readonly WatchSession[]): ChannelSummary[] {
  const totalWatchMsAll = sessions.reduce((acc, s) => acc + s.activeWatchMs, 0);
  const byChannel = new Map<
    string,
    {
      channelKey: string;
      channelName: string;
      channelHandle?: string;
      totalWatchMs: number;
      sessionCount: number;
      videoIds: Set<string>;
      lastWatchedAt: string;
    }
  >();

  for (const s of sessions) {
    const existing = byChannel.get(s.channelKey);
    const channelName = formatChannelName(s.channelName);
    if (!existing) {
      byChannel.set(s.channelKey, {
        channelKey: s.channelKey,
        channelName,
        channelHandle: s.channelHandle,
        totalWatchMs: s.activeWatchMs,
        sessionCount: 1,
        videoIds: new Set([s.videoId]),
        lastWatchedAt: s.startedAt,
      });
    } else {
      existing.totalWatchMs += s.activeWatchMs;
      existing.sessionCount += 1;
      existing.videoIds.add(s.videoId);
      if (existing.channelName === CHANNEL_UNAVAILABLE_LABEL && channelName !== CHANNEL_UNAVAILABLE_LABEL) {
        existing.channelName = channelName;
      }
      if (s.startedAt > existing.lastWatchedAt) {
        existing.lastWatchedAt = s.startedAt;
      }
    }
  }

  return Array.from(byChannel.values())
    .map((entry) => ({
      channelKey: entry.channelKey,
      channelName: entry.channelName,
      channelHandle: entry.channelHandle,
      totalWatchMs: entry.totalWatchMs,
      sessionCount: entry.sessionCount,
      uniqueVideos: entry.videoIds.size,
      lastWatchedAt: entry.lastWatchedAt,
      shareOfTotalPct:
        totalWatchMsAll > 0 ? Math.round((entry.totalWatchMs / totalWatchMsAll) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.totalWatchMs - a.totalWatchMs);
}

/** Aggregate sessions by video ID, sorted descending by watch time. */
export function aggregateByVideo(sessions: readonly WatchSession[]): VideoSummary[] {
  const byVideo = new Map<string, VideoSummary>();

  for (const s of sessions) {
    const existing = byVideo.get(s.videoId);
    const rawTitle = s.title?.trim() ?? '';
    const cleanedTitle = rawTitle ? cleanYouTubeTitle(rawTitle) || rawTitle : '';
    if (!existing) {
      const durationMs = s.videoDurationSec * 1000;
      const pct = durationMs > 0 ? Math.min(100, Math.round((s.mediaProgressMs / durationMs) * 100)) : 0;
      byVideo.set(s.videoId, {
        videoId: s.videoId,
        title: cleanedTitle || formatVideoTitle(null, s.videoId),
        channelKey: s.channelKey,
        channelName: formatChannelName(s.channelName),
        category: s.category,
        contentType: s.contentType,
        videoDurationSec: s.videoDurationSec,
        totalWatchMs: s.activeWatchMs,
        sessionCount: 1,
        completionRatePct: pct,
        lastWatchedAt: s.startedAt,
      });
    } else {
      existing.totalWatchMs += s.activeWatchMs;
      existing.sessionCount += 1;
      const cleaned = cleanedTitle;
      if (cleaned && !cleaned.startsWith('YouTube Video (')) {
        existing.title = cleaned;
      }
      const durationMs = existing.videoDurationSec * 1000;
      if (durationMs > 0) {
        existing.completionRatePct = Math.min(
          100,
          Math.round((existing.totalWatchMs / durationMs) * 100),
        );
      }
      if (s.startedAt > existing.lastWatchedAt) {
        existing.lastWatchedAt = s.startedAt;
      }
    }
  }

  return Array.from(byVideo.values()).sort((a, b) => b.totalWatchMs - a.totalWatchMs);
}

/** Aggregate daily viewing totals sorted chronologically. */
export function aggregateDailySeries(sessions: readonly WatchSession[]): DailyViewingPoint[] {
  const byDay = new Map<
    string,
    { watchMs: number; videosMs: number; shortsMs: number; sessions: number }
  >();

  for (const s of sessions) {
    const date = s.startedAt.slice(0, 10);
    const current = byDay.get(date) ?? { watchMs: 0, videosMs: 0, shortsMs: 0, sessions: 0 };
    current.watchMs += s.activeWatchMs;
    if (s.contentType === 'short') {
      current.shortsMs += s.activeWatchMs;
    } else {
      current.videosMs += s.activeWatchMs;
    }
    current.sessions += 1;
    byDay.set(date, current);
  }

  return Array.from(byDay.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, vals]) => {
      const parsed = new Date(`${date}T00:00:00Z`);
      const label = parsed.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      });
      return {
        date,
        label,
        watchMinutes: Math.round(vals.watchMs / 60000),
        videosMinutes: Math.round(vals.videosMs / 60000),
        shortsMinutes: Math.round(vals.shortsMs / 60000),
        sessions: vals.sessions,
      };
    });
}

/** Aggregate watch sessions into chronological monthly reports with month-over-month deltas. */
export function aggregateMonthlyReports(
  sessions: readonly WatchSession[],
): MonthlyReportSummary[] {
  const byMonth = new Map<string, WatchSession[]>();

  for (const s of sessions) {
    const monthKey = s.startedAt.slice(0, 7);
    const bucket = byMonth.get(monthKey);
    if (bucket) {
      bucket.push(s);
    } else {
      byMonth.set(monthKey, [s]);
    }
  }

  const orderedKeys = Array.from(byMonth.keys()).sort((a, b) => a.localeCompare(b));
  const reports: MonthlyReportSummary[] = [];

  for (let i = 0; i < orderedKeys.length; i += 1) {
    const monthKey = orderedKeys[i]!;
    const monthSessions = byMonth.get(monthKey)!;
    const overview = computeOverviewStats(monthSessions);
    const channels = aggregateByChannel(monthSessions);
    const activeDays = new Set(monthSessions.map((s) => s.startedAt.slice(0, 10))).size;

    const prevReport = i > 0 ? reports[i - 1]! : null;
    const deltaFromPreviousPct =
      prevReport && prevReport.totalWatchMs > 0
        ? Math.round(((overview.totalWatchMs - prevReport.totalWatchMs) / prevReport.totalWatchMs) * 1000) /
          10
        : null;

    const [yearStr, monthStr] = monthKey.split('-');
    const dateObj = new Date(Date.UTC(Number(yearStr), Number(monthStr) - 1, 1));
    const label = dateObj.toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });

    reports.push({
      monthKey,
      label,
      totalWatchMs: overview.totalWatchMs,
      sessionCount: overview.totalSessions,
      uniqueVideos: overview.uniqueVideos,
      uniqueChannels: overview.uniqueChannels,
      topChannelName: channels[0]?.channelName ?? 'None',
      topCategory: overview.topCategory,
      avgDailyMinutes: activeDays > 0 ? Math.round(overview.totalWatchMs / 60000 / activeDays) : 0,
      deltaFromPreviousPct,
    });
  }

  return reports.sort((a, b) => b.monthKey.localeCompare(a.monthKey));
}
