import type { DashboardDataAdapter } from '@/lib/dataAdapter';
import { getConsentState, updateTrackingSettings } from '@ext/storage/consent';
import { clearAllLocalData, deleteWatchSession, listWatchSessions } from '@ext/storage/db';

/**
 * Local-first DashboardDataAdapter backed directly by the extension's IndexedDB
 * (`watch_sessions`) and `chrome.storage.local` (`creatorpass_consent_state`).
 */
export function createExtensionDataAdapter(): DashboardDataAdapter {
  return {
    mode: 'extension',
    async loadSessions() {
      return listWatchSessions();
    },
    async loadSettings() {
      const consent = await getConsentState();
      return consent.settings;
    },
    async saveSettings(patch) {
      const updated = await updateTrackingSettings(patch);
      return updated.settings;
    },
    async deleteSession(sessionId) {
      await deleteWatchSession(sessionId);
    },
    async clearAllData() {
      await clearAllLocalData();
    },
    subscribe(onUpdate) {
      const onStorageChanged = (
        changes: Record<string, chrome.storage.StorageChange>,
        areaName: string,
      ) => {
        if (areaName === 'local' && changes.creatorpass_consent_state) {
          onUpdate();
        }
      };

      const onFocus = () => {
        if (document.visibilityState === 'visible') {
          onUpdate();
        }
      };

      chrome.storage.onChanged.addListener(onStorageChanged);
      document.addEventListener('visibilitychange', onFocus);
      const timer = window.setInterval(onUpdate, 5000);

      return () => {
        chrome.storage.onChanged.removeListener(onStorageChanged);
        document.removeEventListener('visibilitychange', onFocus);
        window.clearInterval(timer);
      };
    },
  };
}
