import type { WatchSession } from '@creatorpass/shared';

export interface ResolvedMetadata {
  videoId: string;
  title: string;
  channelName: string;
  channelKey: string;
  channelHandle?: string;
}

export type ExtensionMessage =
  | { type: 'SESSION_UPSERT'; session: WatchSession }
  | { type: 'RESOLVE_VIDEO_METADATA'; videoId: string }
  | { type: 'GET_EXTENSION_SUMMARY' }
  | { type: 'CLEAR_LOCAL_DATA' };

export interface ExtensionSummaryResponse {
  sessionCount: number;
  totalWatchMs: number;
  recentSessions: WatchSession[];
}
