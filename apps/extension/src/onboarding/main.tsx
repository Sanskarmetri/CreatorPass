import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CheckCircle2, Lock, ShieldCheck, XCircle } from 'lucide-react';
import {
  DEFAULT_CONSENT_STATE,
  getConsentState,
  grantTrackingConsent,
  updateTrackingSettings,
  type ConsentState,
} from '@ext/storage/consent';
import '@ext/styles.css';

export function OnboardingApp() {
  const [state, setState] = useState<ConsentState>(DEFAULT_CONSENT_STATE);
  const [savedBanner, setSavedBanner] = useState<'enabled' | 'paused' | null>(null);

  useEffect(() => {
    void getConsentState().then(setState);
  }, []);

  async function handleEnable() {
    const next = await grantTrackingConsent();
    setState(next);
    setSavedBanner('enabled');
  }

  async function handleKeepPaused() {
    const next = await updateTrackingSettings({ trackingEnabled: false });
    setState(next);
    setSavedBanner('paused');
  }

  return (
    <main className="mx-auto max-w-2xl px-6 py-12">
      <div className="rounded-2xl border border-line bg-card p-8 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-tint text-brand">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-ink">Welcome to CreatorPass</h1>
            <p className="text-xs text-ink-muted">
              Privacy-first personal YouTube watch analytics
            </p>
          </div>
        </div>

        <div className="mt-6 rounded-xl border border-success-border bg-success-tint p-4 text-xs text-success">
          <div className="flex items-center gap-2 font-semibold">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>Prominent Privacy Disclosure</span>
          </div>
          <p className="mt-1.5 leading-relaxed text-success">
            CreatorPass starts <strong>paused</strong>. Nothing is recorded until you click{' '}
            <strong>Agree &amp; Enable Tracking</strong> below. All watch sessions stay stored
            locally on your device.
          </p>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-line bg-surface p-4">
            <h2 className="flex items-center gap-2 text-xs font-semibold text-success">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              What is saved locally
            </h2>
            <ul className="mt-2.5 space-y-1.5 text-xs text-ink-muted">
              <li>• YouTube video &amp; channel you watch</li>
              <li>• Active watch time (pauses &amp; ads excluded)</li>
              <li>• Date and time of each session</li>
            </ul>
          </div>

          <div className="rounded-xl border border-line bg-surface p-4">
            <h2 className="flex items-center gap-2 text-xs font-semibold text-danger">
              <XCircle className="h-4 w-4" aria-hidden="true" />
              Never collected
            </h2>
            <ul className="mt-2.5 space-y-1.5 text-xs text-ink-muted">
              <li>• Never your YouTube or Google password</li>
              <li>• Never other websites outside youtube.com</li>
              <li>• Never sold or sent to ad networks</li>
            </ul>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void handleEnable()}
            className="rounded-lg bg-brand px-5 py-2.5 text-sm font-medium text-on-brand hover:bg-brand-hover cursor-pointer"
          >
            Agree &amp; Enable Tracking
          </button>
          <button
            type="button"
            onClick={() => void handleKeepPaused()}
            className="rounded-lg border border-line-strong bg-card px-4 py-2.5 text-sm font-medium text-ink hover:bg-surface cursor-pointer"
          >
            Keep Paused for Now
          </button>
          <a
            href={chrome.runtime.getURL('dashboard.html')}
            className="ml-auto text-xs font-medium text-brand hover:text-brand-hover"
          >
            Open Dashboard →
          </a>
        </div>

        {savedBanner === 'enabled' ? (
          <p role="status" className="mt-4 text-xs font-medium text-success">
            Tracking is now enabled ({state.consentedAt ? 'consent recorded' : 'ready'}). You can
            watch YouTube normally and check progress anytime from the CreatorPass icon.
          </p>
        ) : null}

        {savedBanner === 'paused' ? (
          <p role="status" className="mt-4 text-xs text-ink-muted">
            Tracking remains paused. You can turn it on anytime from the CreatorPass popup.
          </p>
        ) : null}
      </div>
    </main>
  );
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <OnboardingApp />
    </StrictMode>,
  );
}
