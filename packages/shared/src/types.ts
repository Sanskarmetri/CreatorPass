import { z } from 'zod';

export const ContentTypeSchema = z.enum(['video', 'short']);
export type ContentType = z.infer<typeof ContentTypeSchema>;

export const SessionStatusSchema = z.enum(['active', 'completed', 'recovered']);
export type SessionStatus = z.infer<typeof SessionStatusSchema>;

export const WatchSessionSchema = z.object({
  id: z.string().min(1),
  videoId: z.string().min(1),
  channelKey: z.string().min(1),
  title: z.string().min(1),
  channelName: z.string().min(1),
  channelHandle: z.string().optional(),
  category: z.string().default('General'),
  contentType: ContentTypeSchema,
  startedAt: z.string().datetime(),
  endedAt: z.string().datetime(),
  activeWatchMs: z.number().int().nonnegative(),
  mediaProgressMs: z.number().int().nonnegative(),
  videoDurationSec: z.number().int().positive(),
  playbackRateAvg: z.number().positive().default(1),
  status: SessionStatusSchema,
  isDemoData: z.boolean().default(false),
});

export type WatchSession = Omit<
  z.infer<typeof WatchSessionSchema>,
  'title' | 'channelName'
> & {
  title: string | null;
  channelName: string | null;
};

export const TITLE_UNAVAILABLE_LABEL = 'Title unavailable';
export const CHANNEL_UNAVAILABLE_LABEL = 'Unknown channel';

/** Display a title or a stable fallback containing the video ID when the snapshot is missing. */
export function formatVideoTitle(
  title: string | null | undefined,
  videoId: string,
): string {
  const trimmed = title?.trim();
  return trimmed ? trimmed : `${TITLE_UNAVAILABLE_LABEL} (${videoId})`;
}

/** Display a channel name without allowing a missing snapshot to render blank. */
export function formatChannelName(channelName: string | null | undefined): string {
  return channelName?.trim() || CHANNEL_UNAVAILABLE_LABEL;
}

export const TrackingSettingsSchema = z.object({
  trackingEnabled: z.boolean(),
  trackShorts: z.boolean(),
  pauseWhenTabHidden: z.boolean(),
  excludeAds: z.boolean(),
  retentionDays: z.number().int().min(7).max(3650),
  dateFormat: z.enum(['relative', 'iso']),
  compactMode: z.boolean(),
});

export type TrackingSettings = z.infer<typeof TrackingSettingsSchema>;

export interface ChannelSummary {
  channelKey: string;
  channelName: string;
  channelHandle?: string;
  totalWatchMs: number;
  sessionCount: number;
  uniqueVideos: number;
  lastWatchedAt: string;
  shareOfTotalPct: number;
}

export interface VideoSummary {
  videoId: string;
  title: string;
  channelKey: string;
  channelName: string;
  category: string;
  contentType: ContentType;
  videoDurationSec: number;
  totalWatchMs: number;
  sessionCount: number;
  completionRatePct: number;
  lastWatchedAt: string;
}

export interface DailyViewingPoint {
  date: string; // YYYY-MM-DD
  label: string;
  watchMinutes: number;
  sessions: number;
  videosMinutes: number;
  shortsMinutes: number;
}

export interface MonthlyReportSummary {
  monthKey: string; // YYYY-MM
  label: string;
  totalWatchMs: number;
  sessionCount: number;
  uniqueVideos: number;
  uniqueChannels: number;
  topChannelName: string;
  topCategory: string;
  avgDailyMinutes: number;
  deltaFromPreviousPct: number | null;
}

export interface OverviewStats {
  totalWatchMs: number;
  totalSessions: number;
  uniqueVideos: number;
  uniqueChannels: number;
  avgSessionMs: number;
  topCategory: string;
}

export interface SessionFilter {
  query?: string;
  channelKey?: string;
  contentType?: ContentType | 'all';
  fromDate?: string; // YYYY-MM-DD
  toDate?: string;   // YYYY-MM-DD
}
