import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Clock, ExternalLink, Lock, ShieldCheck, Trash2 } from 'lucide-react';
import { formatDuration } from '@creatorpass/shared';
import {
  DEFAULT_CONSENT_STATE,
  getConsentState,
  grantTrackingConsent,
  updateTrackingSettings,
  type ConsentState,
} from '@ext/storage/consent';
import type { ExtensionMessage, ExtensionSummaryResponse } from '@ext/lib/messages';
import '@ext/styles.css';

export function PopupApp() {
  const [consent, setConsent] = useState<ConsentState>(DEFAULT_CONSENT_STATE);
  const [summary, setSummary] = useState<ExtensionSummaryResponse>({
    sessionCount: 0,
    totalWatchMs: 0,
    recentSessions: [],
  });
  const [confirmClear, setConfirmClear] = useState(false);

  const loadData = useCallback(async () => {
    const [nextConsent, nextSummary] = await Promise.all([
      getConsentState(),
      chrome.runtime.sendMessage({ type: 'GET_EXTENSION_SUMMARY' } satisfies ExtensionMessage),
    ]);
    setConsent(nextConsent);
    if (nextSummary) {
      setSummary(nextSummary as ExtensionSummaryResponse);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleToggleTracking() {
    if (!consent.consentedAt) {
      const next = await grantTrackingConsent();
      setConsent(next);
      return;
    }
    const next = await updateTrackingSettings({
      trackingEnabled: !consent.settings.trackingEnabled,
    });
    setConsent(next);
  }

  async function handleClearLocal() {
    await chrome.runtime.sendMessage({ type: 'CLEAR_LOCAL_DATA' } satisfies ExtensionMessage);
    setConfirmClear(false);
    await loadData();
  }

  function openOnboarding() {
    void chrome.tabs.create({ url: chrome.runtime.getURL('onboarding.html') });
  }

  function openDashboard() {
    void chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html') });
  }

  const needsInitialConsent = !consent.consentedAt;

  return (
    <div className="bg-[#090b10] p-4 text-slate-100">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-300">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <span className="text-sm font-semibold text-white">CreatorPass</span>
        </div>

        <button
          type="button"
          onClick={openOnboarding}
          className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200 cursor-pointer"
        >
          Privacy <ExternalLink className="h-3 w-3" />
        </button>
      </div>

      {/* Consent / Status Card */}
      <div className="mt-4 rounded-xl border border-slate-800 bg-[#0f131c] p-3.5">
        {needsInitialConsent ? (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-300">
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Consent required before tracking</span>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-400">
              Nothing is recorded yet. Review privacy details or turn on local YouTube tracking
              below.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void handleToggleTracking()}
                className="flex-1 rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-400 cursor-pointer"
              >
                Enable Tracking
              </button>
              <button
                type="button"
                onClick={openOnboarding}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                Details
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-white">
                {consent.settings.trackingEnabled ? 'Tracking is On' : 'Tracking is Paused'}
              </p>
              <p className="text-[11px] text-slate-400">Local YouTube watch timer</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={consent.settings.trackingEnabled}
              aria-label="Toggle tracking"
              onClick={() => void handleToggleTracking()}
              className={`relative inline-flex h-6 w-11 items-center rounded-full border transition-colors cursor-pointer ${
                consent.settings.trackingEnabled
                  ? 'border-indigo-400/50 bg-indigo-500'
                  : 'border-slate-700 bg-slate-800'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
                  consent.settings.trackingEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        )}
      </div>

      {/* Local Totals */}
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <div className="rounded-xl border border-slate-800 bg-[#0f131c] p-3">
          <p className="text-[11px] text-slate-400">Time Watched</p>
          <p className="mt-1 text-lg font-semibold text-white tabular-nums">
            {formatDuration(summary.totalWatchMs)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0f131c] p-3">
          <p className="text-[11px] text-slate-400">Saved Sessions</p>
          <p className="mt-1 text-lg font-semibold text-white tabular-nums">
            {summary.sessionCount}
          </p>
        </div>
      </div>

      {/* Recent Local Sessions */}
      <div className="mt-3 rounded-xl border border-slate-800 bg-[#0f131c] p-3">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
          <Clock className="h-3.5 w-3.5 text-indigo-300" aria-hidden="true" />
          <span>Recently Recorded</span>
        </div>

        {summary.recentSessions.length === 0 ? (
          <p className="mt-2 text-[11px] text-slate-500">
            No local sessions yet. Watch a YouTube video after enabling tracking.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-800/70">
            {summary.recentSessions.slice(0, 3).map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-slate-100">{s.title}</p>
                  <p className="truncate text-[10px] text-slate-400">{s.channelName}</p>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-slate-300 tabular-nums">
                  {formatDuration(s.activeWatchMs)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Open Full Dashboard + Clear Local Data */}
      <div className="mt-3 space-y-2.5">
        <button
          type="button"
          onClick={openDashboard}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-indigo-500/35 bg-indigo-500/15 px-3 py-2 text-xs font-medium text-indigo-200 hover:bg-indigo-500/25 cursor-pointer"
        >
          Open Full Dashboard <ExternalLink className="h-3.5 w-3.5" />
        </button>

        <div className="flex items-center justify-between text-[11px]">
        {!confirmClear ? (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            disabled={summary.sessionCount === 0}
            className="inline-flex items-center gap-1 text-slate-400 hover:text-rose-300 disabled:opacity-40 cursor-pointer"
          >
            <Trash2 className="h-3 w-3" /> Clear local data
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <span className="text-rose-300">Delete all local sessions?</span>
            <button
              type="button"
              onClick={() => void handleClearLocal()}
              className="rounded bg-rose-500/20 px-2 py-0.5 text-rose-200 hover:bg-rose-500/30 cursor-pointer"
            >
              Confirm
            </button>
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        )}
        </div>
      </div>
    </div>
  );
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <PopupApp />
    </StrictMode>,
  );
}
