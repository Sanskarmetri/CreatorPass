import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { TrackingSettings, WatchSession } from '@creatorpass/shared';
import { DEFAULT_DEMO_SETTINGS, DEMO_WATCH_SESSIONS } from '@/data/demoSessions';
import {
  createDemoDataAdapter,
  type DashboardDataAdapter,
  type DashboardMode,
} from '@/lib/dataAdapter';

interface DashboardContextValue {
  mode: DashboardMode;
  isDemoMode: boolean;
  isLoading: boolean;
  sessions: WatchSession[];
  settings: TrackingSettings;
  updateSettings: (patch: Partial<TrackingSettings>) => void;
  deleteSession: (sessionId: string) => void;
  clearDemoSessions: () => void;
  restoreDemoSessions: () => void;
  refresh: () => Promise<void>;
}

const DashboardContext = createContext<DashboardContextValue | null>(null);

export function DashboardProvider({
  children,
  adapter,
}: {
  children: ReactNode;
  adapter?: DashboardDataAdapter;
}) {
  const resolvedAdapter = useMemo(
    () => adapter ?? createDemoDataAdapter(),
    [adapter],
  );
  const isDemo = resolvedAdapter.mode === 'demo';

  const [sessions, setSessions] = useState<WatchSession[]>(
    isDemo ? DEMO_WATCH_SESSIONS : [],
  );
  const [settings, setSettings] = useState<TrackingSettings>(DEFAULT_DEMO_SETTINGS);
  const [isLoading, setIsLoading] = useState<boolean>(!isDemo);

  const refresh = useCallback(async () => {
    const [nextSessions, nextSettings] = await Promise.all([
      resolvedAdapter.loadSessions(),
      resolvedAdapter.loadSettings(),
    ]);
    setSessions(nextSessions);
    setSettings(nextSettings);
    setIsLoading(false);
  }, [resolvedAdapter]);

  useEffect(() => {
    if (!isDemo) {
      void refresh();
    }
    if (!resolvedAdapter.subscribe) return;
    return resolvedAdapter.subscribe(() => {
      void refresh();
    });
  }, [isDemo, resolvedAdapter, refresh]);

  const updateSettings = useCallback(
    (patch: Partial<TrackingSettings>) => {
      setSettings((prev) => ({ ...prev, ...patch }));
      void resolvedAdapter.saveSettings(patch).then((saved) => {
        setSettings(saved);
      });
    },
    [resolvedAdapter],
  );

  const deleteSession = useCallback(
    (sessionId: string) => {
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      void resolvedAdapter.deleteSession(sessionId);
    },
    [resolvedAdapter],
  );

  const clearDemoSessions = useCallback(() => {
    setSessions([]);
    void resolvedAdapter.clearAllData();
  }, [resolvedAdapter]);

  const restoreDemoSessions = useCallback(() => {
    if (!resolvedAdapter.restoreDemoData) return;
    void resolvedAdapter.restoreDemoData().then((restored) => {
      setSessions(restored);
    });
  }, [resolvedAdapter]);

  const value = useMemo<DashboardContextValue>(
    () => ({
      mode: resolvedAdapter.mode,
      isDemoMode: isDemo,
      isLoading,
      sessions,
      settings,
      updateSettings,
      deleteSession,
      clearDemoSessions,
      restoreDemoSessions,
      refresh,
    }),
    [
      resolvedAdapter.mode,
      isDemo,
      isLoading,
      sessions,
      settings,
      updateSettings,
      deleteSession,
      clearDemoSessions,
      restoreDemoSessions,
      refresh,
    ],
  );

  return <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>;
}

export function useDashboard(): DashboardContextValue {
  const ctx = useContext(DashboardContext);
  if (!ctx) {
    throw new Error('useDashboard must be used within a DashboardProvider');
  }
  return ctx;
}
