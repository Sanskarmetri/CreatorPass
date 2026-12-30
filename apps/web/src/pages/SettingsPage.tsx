import { useEffect, useState, type FormEvent } from 'react';
import { Cloud, CloudOff, Download, LogOut, RefreshCw } from 'lucide-react';
import { sessionsToCsv, sessionsToJson } from '@creatorpass/shared';
import { useDashboard } from '@/context/DashboardContext';
import {
  authenticateCloudAccount,
  clearCloudAccount,
  loadCloudAccount,
  syncSessionsToCloud,
  type CloudAccountState,
} from '@/lib/cloudSync';
import { triggerFileDownload } from '@/lib/download';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';

export function SettingsPage() {
  const { sessions, settings, isDemoMode, updateSettings } = useDashboard();

  const [cloudAccount, setCloudAccount] = useState<CloudAccountState | null>(null);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('register');
  const [apiUrl, setApiUrl] = useState('http://127.0.0.1:4000');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [cloudStatus, setCloudStatus] = useState<string | null>(null);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    void loadCloudAccount().then((acc) => {
      if (acc) setCloudAccount(acc);
    });
  }, []);

  function handleExportJson() {
    const filename = isDemoMode ? 'creatorpass-sample-history.json' : 'creatorpass-history.json';
    triggerFileDownload(filename, sessionsToJson(sessions, isDemoMode), 'application/json');
  }

  function handleExportCsv() {
    const filename = isDemoMode ? 'creatorpass-sample-history.csv' : 'creatorpass-history.csv';
    triggerFileDownload(filename, sessionsToCsv(sessions), 'text/csv;charset=utf-8');
  }

  async function handleCloudAuth(e: FormEvent) {
    e.preventDefault();
    setCloudError(null);
    setCloudStatus(null);
    setIsBusy(true);
    try {
      const account = await authenticateCloudAccount({
        mode: authMode,
        apiUrl,
        email,
        password,
        displayName,
      });
      setCloudAccount(account);
      setPassword('');
      setCloudStatus(`Signed in as ${account.user.email}`);
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Unable to connect to CreatorPass API');
    } finally {
      setIsBusy(false);
    }
  }

  async function handleSyncNow() {
    if (!cloudAccount) return;
    setCloudError(null);
    setCloudStatus(null);
    setIsBusy(true);
    try {
      const result = await syncSessionsToCloud(cloudAccount, sessions);
      setCloudAccount(result.updatedAccount);
      setCloudStatus(
        result.syncedCount === 0
          ? 'No real local sessions to sync yet.'
          : `Synced ${result.syncedCount} sessions to PostgreSQL.`,
      );
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Sync failed');
    } finally {
      setIsBusy(false);
    }
  }

  async function handleSignOut() {
    await clearCloudAccount();
    setCloudAccount(null);
    setCloudStatus('Signed out. Local-only mode active.');
    setCloudError(null);
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Settings</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Simple preferences for how your history is displayed, exported, and optionally backed up.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Display Preferences</CardTitle>
          <CardDescription>Adjust dates and table spacing</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-ink">Date Style</p>
              <p className="text-xs text-ink-muted">
                Choose friendly local dates or exact UTC times.
              </p>
            </div>
            <select
              value={settings.dateFormat}
              onChange={(e) =>
                updateSettings({ dateFormat: e.target.value as 'relative' | 'iso' })
              }
              aria-label="Date style"
              className="h-9 rounded-lg border border-line-strong bg-card px-3 text-xs text-ink focus:border-brand"
            >
              <option value="relative">Friendly (Dec 10, 2:15 AM)</option>
              <option value="iso">Exact UTC (2026-12-10 02:15 UTC)</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4">
            <div>
              <p className="text-sm font-medium text-ink">Compact Rows</p>
              <p className="text-xs text-ink-muted">Show more videos at once in history tables.</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.compactMode}
              aria-label="Toggle compact table rows"
              onClick={() => updateSettings({ compactMode: !settings.compactMode })}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                settings.compactMode
                  ? 'border-brand bg-brand'
                  : 'border-control bg-line'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full border border-line-strong bg-card transition-transform ${
                  settings.compactMode ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Your Data & Backup</CardTitle>
          <CardDescription>Choose how long history stays on this computer</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-ink">Keep History For</p>
              <p className="text-xs text-ink-muted">
                Older records are automatically cleaned up when the extension starts.
              </p>
            </div>
            <select
              value={settings.retentionDays}
              onChange={(e) => updateSettings({ retentionDays: Number(e.target.value) })}
              aria-label="Local retention days"
              className="h-9 rounded-lg border border-line-strong bg-card px-3 text-xs text-ink focus:border-brand"
            >
              <option value={30}>30 days</option>
              <option value={90}>90 days</option>
              <option value={365}>1 year</option>
              <option value={3650}>Forever (10 years)</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <span className="text-xs text-ink-muted">Export your viewing log anytime</span>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportCsv}
                disabled={sessions.length === 0}
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Download CSV
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={handleExportJson}
                disabled={sessions.length === 0}
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Download JSON
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Optional Cloud Sync (Phase 4) */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              {cloudAccount ? (
                <Cloud className="h-4 w-4 text-success" aria-hidden="true" />
              ) : (
                <CloudOff className="h-4 w-4 text-ink-muted" aria-hidden="true" />
              )}
              Cloud Sync (Optional)
            </CardTitle>
          </div>
          <CardDescription>
            CreatorPass works 100% locally by default. Sign in only if you want to back up real
            watch sessions to your PostgreSQL server. Never enter your YouTube password.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {cloudAccount ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-line bg-surface p-3.5 text-xs">
                <p className="font-medium text-ink">{cloudAccount.user.displayName}</p>
                <p className="text-ink-muted">{cloudAccount.user.email}</p>
                <p className="mt-1 text-ink-muted">
                  Server: {cloudAccount.apiUrl}
                  {cloudAccount.lastSyncedAt
                    ? ` · Last synced ${new Date(cloudAccount.lastSyncedAt).toLocaleString()}`
                    : ''}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => void handleSyncNow()}
                  disabled={isBusy || isDemoMode}
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  {isDemoMode ? 'Sync disabled in Demo Mode' : 'Sync Local History Now'}
                </Button>
                <Button variant="outline" size="sm" onClick={() => void handleSignOut()}>
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Sign Out
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleCloudAuth(e)} className="space-y-3">
              <div className="inline-flex rounded-lg border border-line bg-surface p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setAuthMode('register')}
                  className={`rounded-md px-3 py-1 cursor-pointer ${
                    authMode === 'register' ? 'bg-brand text-on-brand' : 'text-ink-muted'
                  }`}
                >
                  Create Account
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode('login')}
                  className={`rounded-md px-3 py-1 cursor-pointer ${
                    authMode === 'login' ? 'bg-brand text-on-brand' : 'text-ink-muted'
                  }`}
                >
                  Sign In
                </button>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <input
                  type="url"
                  value={apiUrl}
                  onChange={(e) => setApiUrl(e.target.value)}
                  placeholder="API Server URL"
                  aria-label="API server URL"
                  required
                  className="h-9 rounded-lg border border-line-strong bg-card px-3 text-xs text-ink focus:border-brand sm:col-span-2"
                />
                {authMode === 'register' ? (
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Display name"
                    aria-label="Display name"
                    required
                    className="h-9 rounded-lg border border-line-strong bg-card px-3 text-xs text-ink focus:border-brand sm:col-span-2"
                  />
                ) : null}
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  aria-label="Email address"
                  required
                  className="h-9 rounded-lg border border-line-strong bg-card px-3 text-xs text-ink focus:border-brand"
                />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="CreatorPass password (min 8 chars)"
                  aria-label="CreatorPass password"
                  minLength={8}
                  required
                  className="h-9 rounded-lg border border-line-strong bg-card px-3 text-xs text-ink focus:border-brand"
                />
              </div>

              <Button type="submit" variant="secondary" size="sm" disabled={isBusy}>
                {authMode === 'register' ? 'Create CreatorPass Account' : 'Sign In to Sync'}
              </Button>
            </form>
          )}

          {cloudStatus ? (
            <p role="status" className="text-xs text-success">
              {cloudStatus}
            </p>
          ) : null}
          {cloudError ? (
            <p role="alert" className="text-xs text-danger">
              {cloudError}
            </p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
