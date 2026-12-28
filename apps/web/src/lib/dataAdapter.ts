import type { TrackingSettings, WatchSession } from '@creatorpass/shared';
import { DEFAULT_DEMO_SETTINGS, DEMO_WATCH_SESSIONS } from '@/data/demoSessions';

export type DashboardMode = 'demo' | 'extension';

export interface DashboardDataAdapter {
  mode: DashboardMode;
  loadSessions: () => Promise<WatchSession[]>;
  loadSettings: () => Promise<TrackingSettings>;
  saveSettings: (patch: Partial<TrackingSettings>) => Promise<TrackingSettings>;
  deleteSession: (sessionId: string) => Promise<void>;
  clearAllData: () => Promise<void>;
  restoreDemoData?: () => Promise<WatchSession[]>;
  subscribe?: (onUpdate: () => void) => () => void;
}

/** In-memory demo adapter used in Phase 1 standalone UI previews. */
export function createDemoDataAdapter(): DashboardDataAdapter {
  let sessions: WatchSession[] = [...DEMO_WATCH_SESSIONS];
  let settings: TrackingSettings = { ...DEFAULT_DEMO_SETTINGS };

  return {
    mode: 'demo',
    async loadSessions() {
      return [...sessions];
    },
    async loadSettings() {
      return { ...settings };
    },
    async saveSettings(patch) {
      settings = { ...settings, ...patch };
      return { ...settings };
    },
    async deleteSession(sessionId) {
      sessions = sessions.filter((s) => s.id !== sessionId);
    },
    async clearAllData() {
      sessions = [];
    },
    async restoreDemoData() {
      sessions = [...DEMO_WATCH_SESSIONS];
      return [...sessions];
    },
  };
}
