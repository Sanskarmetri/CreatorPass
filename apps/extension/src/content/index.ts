import {
  cleanYouTubeTitle,
  PlaybackTrackerStateMachine,
  parseYouTubeWatchUrl,
  type ParsedYouTubeTarget,
  type VideoMetadataPatch,
  type WatchSession,
} from '@creatorpass/shared';
import { getConsentState, DEFAULT_CONSENT_STATE } from '@ext/storage/consent';
import type { ExtensionMessage, ResolvedMetadata } from '@ext/lib/messages';

const CHECKPOINT_INTERVAL_MS = 5000;

function extractChannelFromAnchor(channelLink: HTMLAnchorElement | null): {
  channelName?: string;
  channelHandle?: string;
  channelKey?: string;
} {
  if (!channelLink) return {};
  const channelName = channelLink.textContent?.trim() || undefined;
  let channelHandle: string | undefined;
  let channelKey: string | undefined;

  const rawHref = channelLink.getAttribute('href');
  if (rawHref) {
    const href = rawHref.split('?')[0] ?? '';
    const part = href.split('/').filter(Boolean)[0];
    if (part?.startsWith('@')) {
      channelHandle = part;
      channelKey = part;
    } else if (href.startsWith('/channel/')) {
      channelKey = href.replace('/channel/', '').split('/')[0];
    }
  }

  return { channelName, channelHandle, channelKey };
}

/**
 * Read metadata strictly from the DOM container matching the active `videoId`
 * so stale DOM from a previous video or hidden watch page never leaks across creators.
 */
function readScopedWatchMetadata(target: ParsedYouTubeTarget): VideoMetadataPatch | null {
  if (target.contentType === 'short') {
    const activeReel = document.querySelector<HTMLElement>('ytd-reel-video-renderer[is-active]');
    if (!activeReel) return null;

    const titleEl = activeReel.querySelector<HTMLElement>(
      'h2.ytd-reel-player-header-renderer, yt-shorts-video-title-view-model h2, #reel-video-title',
    );
    const channelLink = activeReel.querySelector<HTMLAnchorElement>(
      'ytd-channel-name a, a[href^="/@"], a[href^="/channel/"]',
    );
    const title = titleEl?.textContent ? cleanYouTubeTitle(titleEl.textContent) : '';
    const channel = extractChannelFromAnchor(channelLink);
    if (!title && !channel.channelName) return null;
    return {
      title: title || undefined,
      ...channel,
      isOfficial: false,
    };
  }

  // Standard watch page: prefer ytd-watch-flexy whose `video-id` matches the active URL
  const matchingFlexy = document.querySelector<HTMLElement>(
    `ytd-watch-flexy[video-id="${CSS.escape(target.videoId)}"]`,
  );
  const anyFlexy = document.querySelector<HTMLElement>('ytd-watch-flexy');

  // If YouTube's flexy element exists with a DIFFERENT video-id, DOM hasn't updated yet — bail out!
  if (anyFlexy && anyFlexy.getAttribute('video-id') && !matchingFlexy) {
    return null;
  }

  const root: ParentNode = matchingFlexy ?? document;
  const heading = root.querySelector<HTMLElement>(
    'ytd-watch-metadata h1 yt-formatted-string, #title h1 yt-formatted-string',
  );
  const headingTitle = heading?.textContent ? cleanYouTubeTitle(heading.textContent) : '';
  const fallbackDocTitle = matchingFlexy ? cleanYouTubeTitle(document.title) : '';
  const title = headingTitle || fallbackDocTitle;

  const channelLink = root.querySelector<HTMLAnchorElement>(
    'ytd-watch-metadata ytd-channel-name a, #owner ytd-channel-name a',
  );
  const channel = extractChannelFromAnchor(channelLink);

  if (!title && !channel.channelName) return null;
  return {
    title: title || undefined,
    ...channel,
    isOfficial: false,
  };
}

function isPlayerShowingAd(): boolean {
  const player = document.getElementById('movie_player');
  if (!player) return false;
  return player.classList.contains('ad-showing') || player.classList.contains('ad-interrupting');
}

function sendSessionUpsert(session: WatchSession | null): void {
  if (!session) return;
  const msg: ExtensionMessage = { type: 'SESSION_UPSERT', session };
  void chrome.runtime.sendMessage(msg).catch(() => {
    // Ignore transient wakeup failures during tab unload
  });
}

async function resolveMetadata(videoId: string): Promise<ResolvedMetadata | null> {
  try {
    const msg: ExtensionMessage = { type: 'RESOLVE_VIDEO_METADATA', videoId };
    const response = (await chrome.runtime.sendMessage(msg)) as
      | { ok?: boolean; metadata?: ResolvedMetadata | null }
      | undefined;
    return response?.metadata ?? null;
  } catch {
    return null;
  }
}

async function initContentTracker(): Promise<void> {
  document.documentElement.setAttribute('data-creatorpass-tracker', 'ready');
  const initialConsent = await getConsentState().catch(() => DEFAULT_CONSENT_STATE);
  const tracker = new PlaybackTrackerStateMachine(initialConsent.settings);

  let attachedVideo: HTMLVideoElement | null = null;
  let observedPlayer: HTMLElement | null = null;
  let playerObserver: MutationObserver | null = null;
  let lastSeenUrl = '';

  const syncPlayerSignals = () => {
    const video = document.querySelector<HTMLVideoElement>('video.html5-main-video, video');
    const isAdShowing = isPlayerShowingAd();
    const isTabHidden = document.visibilityState !== 'visible';

    if (!video) {
      tracker.setPlaybackSignals({ isPlaying: false, isTabHidden, isAdShowing }, Date.now());
      return;
    }

    const isPlaying = !video.paused && !video.ended && video.readyState >= 2;
    const isBuffering = !video.paused && !video.ended && video.readyState < 3;

    tracker.setPlaybackSignals(
      {
        isPlaying,
        isBuffering,
        isTabHidden,
        isAdShowing,
        playbackRate: video.playbackRate || 1,
        currentTimeSec: Number.isFinite(video.currentTime) ? video.currentTime : 0,
        videoDurationSec:
          Number.isFinite(video.duration) && video.duration > 0
            ? Math.round(video.duration)
            : undefined,
      },
      Date.now(),
    );
  };

  const attachVideoListeners = () => {
    const player = document.getElementById('movie_player');
    if (player && player !== observedPlayer) {
      playerObserver?.disconnect();
      observedPlayer = player;
      playerObserver = new MutationObserver(() => {
        syncPlayerSignals();
      });
      playerObserver.observe(player, { attributes: true, attributeFilter: ['class'] });
    }

    const video = document.querySelector<HTMLVideoElement>('video.html5-main-video, video');
    if (!video || video === attachedVideo) return;
    attachedVideo = video;

    const events = [
      'play',
      'playing',
      'pause',
      'ended',
      'waiting',
      'stalled',
      'seeking',
      'ratechange',
      'loadedmetadata',
    ];
    for (const evt of events) {
      video.addEventListener(evt, () => {
        syncPlayerSignals();
        if (evt === 'pause' || evt === 'ended') {
          sendSessionUpsert(tracker.toCheckpoint(Date.now()));
        }
      });
    }
  };

  const handleNavigation = async () => {
    const currentUrl = window.location.href;
    if (currentUrl === lastSeenUrl) return;
    lastSeenUrl = currentUrl;

    const parsed = parseYouTubeWatchUrl(currentUrl);
    const scopedFallback = parsed ? (readScopedWatchMetadata(parsed) ?? undefined) : undefined;
    const { finalized, startedSessionId } = tracker.navigate(
      currentUrl,
      Date.now(),
      scopedFallback,
    );
    sendSessionUpsert(finalized);

    if (startedSessionId && parsed) {
      attachVideoListeners();
      syncPlayerSignals();

      const official = await resolveMetadata(parsed.videoId);
      if (official && tracker.getActiveSessionId() === startedSessionId) {
        tracker.updateMetadata({ ...official, isOfficial: true });
        sendSessionUpsert(tracker.toCheckpoint(Date.now()));
      } else if (tracker.getActiveSessionId() === startedSessionId) {
        // Re-check scoped DOM after navigation settles if oEmbed was unavailable
        const settled = readScopedWatchMetadata(parsed);
        if (settled) {
          tracker.updateMetadata(settled);
          sendSessionUpsert(tracker.toCheckpoint(Date.now()));
        }
      }
    }
  };

  // Finalize current video immediately when YouTube begins navigating away
  window.addEventListener('yt-navigate-start', () => {
    sendSessionUpsert(tracker.finalize(Date.now(), 'completed'));
  });
  window.addEventListener('yt-navigate-finish', () => void handleNavigation());
  window.addEventListener('yt-page-data-updated', () => {
    const parsed = parseYouTubeWatchUrl(window.location.href);
    if (parsed && tracker.getActiveVideoId() === parsed.videoId) {
      const settled = readScopedWatchMetadata(parsed);
      if (settled) {
        tracker.updateMetadata(settled);
      }
    }
    attachVideoListeners();
  });
  window.addEventListener('popstate', () => void handleNavigation());
  document.addEventListener('visibilitychange', () => {
    syncPlayerSignals();
    if (document.visibilityState !== 'visible') {
      sendSessionUpsert(tracker.toCheckpoint(Date.now()));
    }
  });
  window.addEventListener('pagehide', () => {
    sendSessionUpsert(tracker.finalize(Date.now(), 'completed'));
  });

  // React to opt-in / opt-out consent changes immediately
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local' || !changes.creatorpass_consent_state) return;
    const next = changes.creatorpass_consent_state.newValue as
      | typeof initialConsent
      | undefined;
    if (!next?.settings) return;

    const finalized = tracker.updateSettings(next.settings, Date.now());
    sendSessionUpsert(finalized);
    if (next.settings.trackingEnabled && !tracker.getActiveSessionId()) {
      lastSeenUrl = '';
      void handleNavigation();
    }
  });

  // Periodic checkpoint every 5 seconds + lightweight SPA/ad state sync
  window.setInterval(() => {
    if (window.location.href !== lastSeenUrl) {
      void handleNavigation();
    }
    attachVideoListeners();
    syncPlayerSignals();
    sendSessionUpsert(tracker.toCheckpoint(Date.now()));
  }, CHECKPOINT_INTERVAL_MS);

  await handleNavigation();
}

void initContentTracker();
