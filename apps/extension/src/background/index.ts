import {
  clearAllLocalData,
  listWatchSessions,
  pruneExpiredSessions,
  recoverDanglingSessions,
  upsertWatchSession,
} from '@ext/storage/db';
import { DEFAULT_CONSENT_STATE, getConsentState, saveConsentState } from '@ext/storage/consent';
import type { ExtensionMessage, ExtensionSummaryResponse } from '@ext/lib/messages';
import { resolveVideoViaOEmbed } from './oembed';

let startupRecoveryDone = false;

async function tryBackgroundSync(session: import('@creatorpass/shared').WatchSession): Promise<void> {
  try {
    const res = await chrome.storage.local.get('creatorpass_cloud_account');
    const account = res.creatorpass_cloud_account as
      | { apiUrl?: string; token?: string }
      | undefined;
    if (!account?.apiUrl || !account?.token) return;

    await fetch(`${account.apiUrl.replace(/\/+$/, '')}/api/sessions/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${account.token}`,
      },
      body: JSON.stringify({ sessions: [session] }),
    });
  } catch {
    // Local tracking remains authoritative when offline or server is stopped
  }
}

async function ensureStartupRecovery(): Promise<void> {
  if (startupRecoveryDone) return;
  startupRecoveryDone = true;
  await recoverDanglingSessions();
  const consent = await getConsentState();
  await pruneExpiredSessions(consent.settings.retentionDays);
}

chrome.runtime.onInstalled.addListener(async (details) => {
  const existing = await getConsentState();
  if (details.reason === 'install') {
    await saveConsentState(DEFAULT_CONSENT_STATE);
    await chrome.tabs.create({ url: chrome.runtime.getURL('onboarding.html') });
  } else if (!existing.consentedAt) {
    await saveConsentState(existing);
  }
});

chrome.runtime.onStartup.addListener(async () => {
  startupRecoveryDone = false;
  await ensureStartupRecovery();
});

chrome.runtime.onMessage.addListener(
  (message: ExtensionMessage, _sender, sendResponse): boolean => {
    void (async () => {
      await ensureStartupRecovery();

      if (message.type === 'SESSION_UPSERT') {
        const consent = await getConsentState();
        if (!consent.settings.trackingEnabled && message.session.status === 'active') {
          sendResponse({ ok: false, reason: 'consent_disabled' });
          return;
        }
        await upsertWatchSession(message.session);
        if (message.session.status === 'completed' && !message.session.isDemoData) {
          void tryBackgroundSync(message.session);
        }
        sendResponse({ ok: true });
        return;
      }

      if (message.type === 'RESOLVE_VIDEO_METADATA') {
        const metadata = await resolveVideoViaOEmbed(message.videoId);
        sendResponse({ ok: true, metadata });
        return;
      }

      if (message.type === 'GET_EXTENSION_SUMMARY') {
        const sessions = await listWatchSessions();
        const totalWatchMs = sessions.reduce((acc, s) => acc + s.activeWatchMs, 0);
        const summary: ExtensionSummaryResponse = {
          sessionCount: sessions.length,
          totalWatchMs,
          recentSessions: sessions.slice(0, 5),
        };
        sendResponse(summary);
        return;
      }

      if (message.type === 'CLEAR_LOCAL_DATA') {
        await clearAllLocalData();
        sendResponse({ ok: true });
      }
    })();

    return true;
  },
);
