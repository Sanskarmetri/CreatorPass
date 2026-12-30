import type { ContentType, SessionStatus, TrackingSettings, WatchSession } from './types.js';

export const MIN_RECORDABLE_WATCH_MS = 1000;
export const MAX_TICK_DELTA_MS = 10_000;
export const METADATA_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days (YouTube API policy cap)

const VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{6,20}$/;

/** Strip YouTube tab suffix ("- YouTube") and leading notification counts ("(1) ", "(2) "). */
export function cleanYouTubeTitle(raw: string): string {
  return raw
    .replace(/\s*-\s*YouTube$/i, '')
    .replace(/^(?:\(\d+\+?\)\s*)+/, '')
    .trim();
}

export interface ParsedYouTubeTarget {
  videoId: string;
  contentType: ContentType;
}

/** Parse a YouTube URL into a trackable video or Short ID; returns null for non-watch pages. */
export function parseYouTubeWatchUrl(urlStr: string): ParsedYouTubeTarget | null {
  let url: URL;
  try {
    url = new URL(urlStr);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase();
  if (host !== 'www.youtube.com' && host !== 'youtube.com' && host !== 'm.youtube.com') {
    return null;
  }

  if (url.pathname === '/watch') {
    const v = url.searchParams.get('v')?.trim() ?? '';
    if (!VIDEO_ID_REGEX.test(v)) return null;
    return { videoId: v, contentType: 'video' };
  }

  if (url.pathname.startsWith('/shorts/')) {
    const segment = url.pathname.slice('/shorts/'.length).split('/')[0]?.trim() ?? '';
    if (!VIDEO_ID_REGEX.test(segment)) return null;
    return { videoId: segment, contentType: 'short' };
  }

  return null;
}

export interface PlaybackSignals {
  isPlaying?: boolean;
  isBuffering?: boolean;
  isTabHidden?: boolean;
  isAdShowing?: boolean;
  playbackRate?: number;
  currentTimeSec?: number;
  videoDurationSec?: number;
}

export interface VideoMetadataPatch {
  title?: string;
  channelName?: string;
  channelKey?: string;
  channelHandle?: string;
  category?: string;
  videoDurationSec?: number;
  isOfficial?: boolean;
}

interface ActiveSessionState {
  sessionId: string;
  videoId: string;
  contentType: ContentType;
  startedAtMs: number;
  lastTickMs: number;
  activeWatchMs: number;
  mediaProgressMs: number;
  maxPositionMs: number;
  playbackRateSum: number;
  playbackRateSamples: number;
  isPlaying: boolean;
  isBuffering: boolean;
  isTabHidden: boolean;
  isAdShowing: boolean;
  playbackRate: number;
  videoDurationSec: number;
  title: string;
  channelName: string;
  channelKey: string;
  channelHandle?: string;
  category: string;
  hasOfficialMetadata: boolean;
}

/**
 * Deterministic state machine for tracking a single YouTube watch session in a tab.
 * Prevents duplicate sessions on repeated SPA events, excludes ads/pauses/buffering/hidden tabs,
 * and clamps large clock jumps from OS sleep.
 */
export class PlaybackTrackerStateMachine {
  private settings: TrackingSettings;
  private active: ActiveSessionState | null = null;
  private createId: () => string;

  constructor(
    initialSettings: TrackingSettings,
    createId: () => string = () => globalThis.crypto.randomUUID(),
  ) {
    this.settings = { ...initialSettings };
    this.createId = createId;
  }

  public getActiveVideoId(): string | null {
    return this.active?.videoId ?? null;
  }

  public getActiveSessionId(): string | null {
    return this.active?.sessionId ?? null;
  }

  public isActivelyAccumulating(): boolean {
    if (!this.active || !this.settings.trackingEnabled) return false;
    if (!this.active.isPlaying || this.active.isBuffering) return false;
    if (this.settings.pauseWhenTabHidden && this.active.isTabHidden) return false;
    if (this.settings.excludeAds && this.active.isAdShowing) return false;
    return true;
  }

  public updateSettings(next: TrackingSettings, nowMs: number): WatchSession | null {
    const wasEnabled = this.settings.trackingEnabled;
    const prevTrackShorts = this.settings.trackShorts;
    this.tick(nowMs);
    this.settings = { ...next };

    if (!this.active) return null;

    if (wasEnabled && !next.trackingEnabled) {
      return this.finalize(nowMs, 'completed');
    }
    if (prevTrackShorts && !next.trackShorts && this.active.contentType === 'short') {
      return this.finalize(nowMs, 'completed');
    }
    return null;
  }

  /**
   * Handle SPA or full navigation to `urlStr`.
   * - Same videoId: updates metadata without creating a duplicate session.
   * - Different videoId or non-watch page: finalizes previous session (if >= 1s) and starts new one if allowed.
   */
  public navigate(
    urlStr: string,
    nowMs: number,
    metadata?: VideoMetadataPatch,
  ): { finalized: WatchSession | null; startedSessionId: string | null } {
    const parsed = parseYouTubeWatchUrl(urlStr);

    if (this.active && parsed && this.active.videoId === parsed.videoId) {
      if (metadata) {
        this.updateMetadata(metadata);
      }
      return { finalized: null, startedSessionId: this.active.sessionId };
    }

    const finalized = this.finalize(nowMs, 'completed');

    if (!parsed || !this.settings.trackingEnabled) {
      return { finalized, startedSessionId: null };
    }
    if (parsed.contentType === 'short' && !this.settings.trackShorts) {
      return { finalized, startedSessionId: null };
    }

    const sessionId = this.createId();
    this.active = {
      sessionId,
      videoId: parsed.videoId,
      contentType: parsed.contentType,
      startedAtMs: nowMs,
      lastTickMs: nowMs,
      activeWatchMs: 0,
      mediaProgressMs: 0,
      maxPositionMs: 0,
      playbackRateSum: 1,
      playbackRateSamples: 1,
      isPlaying: false,
      isBuffering: false,
      isTabHidden: false,
      isAdShowing: false,
      playbackRate: 1,
      videoDurationSec:
        metadata?.videoDurationSec && metadata.videoDurationSec > 0
          ? Math.round(metadata.videoDurationSec)
          : parsed.contentType === 'short'
            ? 60
            : 1,
      title:
        (metadata?.title ? cleanYouTubeTitle(metadata.title) : '') ||
        `YouTube Video (${parsed.videoId})`,
      channelName: metadata?.channelName?.trim() || 'Unknown Channel',
      channelKey: metadata?.channelKey?.trim() || 'unknown',
      channelHandle: metadata?.channelHandle,
      category: metadata?.category?.trim() || 'General',
      hasOfficialMetadata: Boolean(metadata?.isOfficial),
    };

    return { finalized, startedSessionId: sessionId };
  }

  public updateMetadata(metadata: VideoMetadataPatch): void {
    if (!this.active) return;
    if (this.active.hasOfficialMetadata && !metadata.isOfficial) {
      return;
    }
    if (metadata.isOfficial) {
      this.active.hasOfficialMetadata = true;
    }
    const cleanedTitle = metadata.title ? cleanYouTubeTitle(metadata.title) : '';
    if (cleanedTitle) this.active.title = cleanedTitle;
    if (metadata.channelName?.trim()) this.active.channelName = metadata.channelName.trim();
    if (metadata.channelKey?.trim()) this.active.channelKey = metadata.channelKey.trim();
    if (metadata.channelHandle !== undefined) this.active.channelHandle = metadata.channelHandle;
    if (metadata.category?.trim()) this.active.category = metadata.category.trim();
    if (metadata.videoDurationSec && metadata.videoDurationSec > 0) {
      this.active.videoDurationSec = Math.round(metadata.videoDurationSec);
    }
  }

  public setPlaybackSignals(signals: PlaybackSignals, nowMs: number): void {
    if (!this.active) return;
    this.tick(nowMs);

    if (signals.isPlaying !== undefined) this.active.isPlaying = signals.isPlaying;
    if (signals.isBuffering !== undefined) this.active.isBuffering = signals.isBuffering;
    if (signals.isTabHidden !== undefined) this.active.isTabHidden = signals.isTabHidden;
    if (signals.isAdShowing !== undefined) this.active.isAdShowing = signals.isAdShowing;

    if (signals.playbackRate !== undefined && signals.playbackRate > 0) {
      this.active.playbackRate = signals.playbackRate;
      this.active.playbackRateSum += signals.playbackRate;
      this.active.playbackRateSamples += 1;
    }

    if (signals.videoDurationSec !== undefined && signals.videoDurationSec > 0) {
      this.active.videoDurationSec = Math.round(signals.videoDurationSec);
    }

    if (signals.currentTimeSec !== undefined && signals.currentTimeSec >= 0) {
      const posMs = Math.round(signals.currentTimeSec * 1000);
      if (posMs > this.active.maxPositionMs) {
        this.active.maxPositionMs = posMs;
      }
    }
  }

  public tick(nowMs: number): void {
    if (!this.active) return;

    const rawDelta = Math.max(0, nowMs - this.active.lastTickMs);
    this.active.lastTickMs = nowMs;

    if (!this.isActivelyAccumulating() || rawDelta === 0) {
      return;
    }

    // A gap larger than the heartbeat tolerance is treated as OS sleep/throttling and excluded
    // entirely; counting part of it would make sleep look like active watch time.
    if (rawDelta > MAX_TICK_DELTA_MS) {
      return;
    }
    this.active.activeWatchMs += rawDelta;
    this.active.mediaProgressMs += Math.round(rawDelta * this.active.playbackRate);
  }

  public toCheckpoint(nowMs: number): WatchSession | null {
    if (!this.active) return null;
    this.tick(nowMs);
    if (this.active.activeWatchMs < MIN_RECORDABLE_WATCH_MS) {
      return null;
    }
    return this.buildRecord(this.active, nowMs, 'active');
  }

  public finalize(
    nowMs: number,
    status: Exclude<SessionStatus, 'active'> = 'completed',
  ): WatchSession | null {
    if (!this.active) return null;
    this.tick(nowMs);
    const snapshot = this.active;
    this.active = null;

    if (snapshot.activeWatchMs < MIN_RECORDABLE_WATCH_MS) {
      return null;
    }
    return this.buildRecord(snapshot, nowMs, status);
  }

  private buildRecord(
    state: ActiveSessionState,
    nowMs: number,
    status: SessionStatus,
  ): WatchSession {
    const durationMs = state.videoDurationSec * 1000;
    const clampedMediaProgress =
      durationMs > 0 ? Math.min(state.mediaProgressMs, durationMs) : state.mediaProgressMs;
    const avgRate =
      state.playbackRateSamples > 0
        ? Math.round((state.playbackRateSum / state.playbackRateSamples) * 100) / 100
        : 1;

    return {
      id: state.sessionId,
      videoId: state.videoId,
      channelKey: state.channelKey,
      title: state.title,
      channelName: state.channelName,
      channelHandle: state.channelHandle,
      category: state.category,
      contentType: state.contentType,
      startedAt: new Date(state.startedAtMs).toISOString(),
      endedAt: new Date(Math.max(state.startedAtMs, nowMs)).toISOString(),
      activeWatchMs: Math.round(state.activeWatchMs),
      mediaProgressMs: Math.round(clampedMediaProgress),
      videoDurationSec: state.videoDurationSec,
      playbackRateAvg: avgRate,
      status,
      isDemoData: false,
    };
  }
}
