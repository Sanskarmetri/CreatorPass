import type { WatchSession } from '@creatorpass/shared';

const CLOUD_STORAGE_KEY = 'creatorpass_cloud_account';

export interface CloudAccountState {
  apiUrl: string;
  token: string;
  user: {
    id: string;
    email: string;
    displayName: string;
  };
  lastSyncedAt: string | null;
}

interface ChromeStorageAreaLike {
  get: (key: string) => Promise<Record<string, unknown>>;
  set: (items: Record<string, unknown>) => Promise<void>;
  remove: (key: string) => Promise<void>;
}

function getChromeLocalStorage(): ChromeStorageAreaLike | null {
  const g = globalThis as { chrome?: { storage?: { local?: ChromeStorageAreaLike } } };
  return g.chrome?.storage?.local ?? null;
}

export async function loadCloudAccount(): Promise<CloudAccountState | null> {
  const chromeLocal = getChromeLocalStorage();
  if (chromeLocal) {
    const res = await chromeLocal.get(CLOUD_STORAGE_KEY);
    return (res[CLOUD_STORAGE_KEY] as CloudAccountState | undefined) ?? null;
  }
  const raw = globalThis.localStorage?.getItem(CLOUD_STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as CloudAccountState;
  } catch {
    return null;
  }
}

export async function saveCloudAccount(state: CloudAccountState): Promise<void> {
  const chromeLocal = getChromeLocalStorage();
  if (chromeLocal) {
    await chromeLocal.set({ [CLOUD_STORAGE_KEY]: state });
    return;
  }
  globalThis.localStorage?.setItem(CLOUD_STORAGE_KEY, JSON.stringify(state));
}

export async function clearCloudAccount(): Promise<void> {
  const chromeLocal = getChromeLocalStorage();
  if (chromeLocal) {
    await chromeLocal.remove(CLOUD_STORAGE_KEY);
    return;
  }
  globalThis.localStorage?.removeItem(CLOUD_STORAGE_KEY);
}

function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export async function authenticateCloudAccount(params: {
  mode: 'register' | 'login';
  apiUrl: string;
  email: string;
  password: string;
  displayName?: string;
}): Promise<CloudAccountState> {
  const baseUrl = normalizeBaseUrl(params.apiUrl);
  const endpoint = params.mode === 'register' ? '/api/auth/register' : '/api/auth/login';
  const body =
    params.mode === 'register'
      ? {
          email: params.email,
          password: params.password,
          displayName: params.displayName?.trim() || params.email.split('@')[0] || 'CreatorPass User',
        }
      : {
          email: params.email,
          password: params.password,
        };

  const response = await fetch(`${baseUrl}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const data = (await response.json()) as {
    token?: string;
    user?: CloudAccountState['user'];
    error?: string;
  };

  if (!response.ok || !data.token || !data.user) {
    throw new Error(data.error ?? 'Authentication failed');
  }

  const nextState: CloudAccountState = {
    apiUrl: baseUrl,
    token: data.token,
    user: data.user,
    lastSyncedAt: null,
  };
  await saveCloudAccount(nextState);
  return nextState;
}

export async function syncSessionsToCloud(
  account: CloudAccountState,
  sessions: readonly WatchSession[],
): Promise<{ syncedCount: number; updatedAccount: CloudAccountState }> {
  const realSessions = sessions.filter((s) => !s.isDemoData);
  if (realSessions.length === 0) {
    return { syncedCount: 0, updatedAccount: account };
  }

  let totalSynced = 0;
  for (let i = 0; i < realSessions.length; i += 100) {
    const batch = realSessions.slice(i, i + 100);
    const response = await fetch(`${normalizeBaseUrl(account.apiUrl)}/api/sessions/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${account.token}`,
      },
      body: JSON.stringify({ sessions: batch }),
    });

    const data = (await response.json()) as { syncedCount?: number; error?: string };
    if (!response.ok) {
      throw new Error(data.error ?? 'Cloud sync failed');
    }
    totalSynced += data.syncedCount ?? batch.length;
  }

  const updatedAccount: CloudAccountState = {
    ...account,
    lastSyncedAt: new Date().toISOString(),
  };
  await saveCloudAccount(updatedAccount);
  return { syncedCount: totalSynced, updatedAccount };
}

export type ShareScopeLevel = 'aggregate_only' | 'session_summary';

export interface SharingGrantRecord {
  id: string;
  channelId: string;
  channelTitle: string;
  status: 'active' | 'revoked';
  scopeLevel: ShareScopeLevel;
  grantedAt: string;
  revokedAt: string | null;
}

export interface SharingAuditRecord {
  id: string;
  channelId: string;
  action: 'granted' | 'revoked' | 'viewed_by_creator' | 'deleted_by_viewer';
  metadataJson: Record<string, unknown>;
  createdAt: string;
}

export interface CreatorProfileRecord {
  id: string;
  channelId: string;
  channelHandle: string | null;
  channelTitle: string;
  verifiedAt: string;
}

export interface CreatorAnalyticsChannel {
  channelId: string;
  channelHandle: string | null;
  channelTitle: string;
}

export interface CreatorAnalyticsSuppressedResponse {
  channel: CreatorAnalyticsChannel;
  suppressed: true;
  threshold: number;
  contributingViewers: string;
}

export interface CreatorAnalyticsActiveResponse {
  channel: CreatorAnalyticsChannel;
  suppressed: false;
  activeGrantCount: number;
  contributingViewers: number;
  totalSharedWatchMs: number;
  totalSharedSessions: number;
  topVideos: Array<{
    videoId: string;
    title: string;
    totalWatchMs: number;
    sessionCount: number;
  }>;
}

export type CreatorAnalyticsResponse =
  | CreatorAnalyticsSuppressedResponse
  | CreatorAnalyticsActiveResponse;

async function authedJson<T>(
  account: CloudAccountState,
  path: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(`${normalizeBaseUrl(account.apiUrl)}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${account.token}`,
      ...(init?.headers ?? {}),
    },
  });
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error ?? `Request failed (${res.status})`);
  }
  return data;
}

export async function fetchSharingGrants(
  account: CloudAccountState,
): Promise<SharingGrantRecord[]> {
  const data = await authedJson<{ grants: SharingGrantRecord[] }>(account, '/api/sharing/grants');
  return data.grants;
}

export async function createSharingGrant(
  account: CloudAccountState,
  input: { channelId: string; channelTitle: string; scopeLevel: ShareScopeLevel },
): Promise<SharingGrantRecord> {
  const data = await authedJson<{ grant: SharingGrantRecord }>(account, '/api/sharing/grants', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.grant;
}

export async function revokeSharingGrant(
  account: CloudAccountState,
  grantId: string,
): Promise<SharingGrantRecord> {
  const data = await authedJson<{ grant: SharingGrantRecord }>(
    account,
    `/api/sharing/grants/${encodeURIComponent(grantId)}/revoke`,
    { method: 'POST' },
  );
  return data.grant;
}

export async function fetchSharingAuditLogs(
  account: CloudAccountState,
): Promise<SharingAuditRecord[]> {
  const data = await authedJson<{ logs: SharingAuditRecord[] }>(account, '/api/sharing/audit');
  return data.logs;
}

export async function fetchCreatorSharingEnabled(
  account: CloudAccountState,
): Promise<boolean> {
  const data = await authedJson<{ creatorSharingEnabled?: boolean }>(account, '/api/health');
  return data.creatorSharingEnabled === true;
}

export async function fetchCreatorProfile(
  account: CloudAccountState,
): Promise<CreatorProfileRecord | null> {
  const data = await authedJson<{ profile: CreatorProfileRecord | null }>(
    account,
    '/api/creator/profile',
  );
  return data.profile;
}

export async function verifyCreatorChannel(
  account: CloudAccountState,
  oauthAccessToken: string,
): Promise<CreatorProfileRecord> {
  const data = await authedJson<{ profile: CreatorProfileRecord }>(account, '/api/creator/verify', {
    method: 'POST',
    body: JSON.stringify({ oauthAccessToken }),
  });
  return data.profile;
}

export async function deleteCreatorProfile(account: CloudAccountState): Promise<void> {
  await authedJson<{ deleted: boolean }>(account, '/api/creator/profile', { method: 'DELETE' });
}

export async function fetchCreatorAnalytics(
  account: CloudAccountState,
): Promise<CreatorAnalyticsResponse> {
  return authedJson<CreatorAnalyticsResponse>(account, '/api/creator/analytics');
}
