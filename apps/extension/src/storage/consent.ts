import type { TrackingSettings } from '@creatorpass/shared';

export const CONSENT_VERSION = '1.0.0';
const STORAGE_KEY = 'creatorpass_consent_state';

export interface ConsentState {
  consentedAt: string | null;
  consentVersion: string | null;
  settings: TrackingSettings;
}

export const DEFAULT_CONSENT_STATE: ConsentState = {
  consentedAt: null,
  consentVersion: null,
  settings: {
    trackingEnabled: false, // Explicit opt-in required before any tracking begins
    trackShorts: true,
    pauseWhenTabHidden: true,
    excludeAds: true,
    retentionDays: 365,
    dateFormat: 'relative',
    compactMode: false,
  },
};

export async function getConsentState(): Promise<ConsentState> {
  const result = await chrome.storage.local.get(STORAGE_KEY);
  const raw = result[STORAGE_KEY] as Partial<ConsentState> | undefined;
  if (!raw || !raw.settings) {
    return structuredClone(DEFAULT_CONSENT_STATE);
  }
  return {
    consentedAt: raw.consentedAt ?? null,
    consentVersion: raw.consentVersion ?? null,
    settings: {
      ...DEFAULT_CONSENT_STATE.settings,
      ...raw.settings,
    },
  };
}

export async function saveConsentState(next: ConsentState): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEY]: next });
}

export async function grantTrackingConsent(): Promise<ConsentState> {
  const current = await getConsentState();
  const updated: ConsentState = {
    consentedAt: current.consentedAt ?? new Date().toISOString(),
    consentVersion: CONSENT_VERSION,
    settings: {
      ...current.settings,
      trackingEnabled: true,
    },
  };
  await saveConsentState(updated);
  return updated;
}

export async function updateTrackingSettings(
  patch: Partial<TrackingSettings>,
): Promise<ConsentState> {
  const current = await getConsentState();
  const updated: ConsentState = {
    ...current,
    consentedAt:
      patch.trackingEnabled && !current.consentedAt
        ? new Date().toISOString()
        : current.consentedAt,
    consentVersion:
      patch.trackingEnabled && !current.consentVersion
        ? CONSENT_VERSION
        : current.consentVersion,
    settings: {
      ...current.settings,
      ...patch,
    },
  };
  await saveConsentState(updated);
  return updated;
}
