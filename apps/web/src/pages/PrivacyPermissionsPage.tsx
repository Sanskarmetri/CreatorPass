import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Eye,
  History,
  Lock,
  RotateCcw,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import { aggregateByChannel } from '@creatorpass/shared';
import { useDashboard } from '@/context/DashboardContext';
import {
  createSharingGrant,
  fetchSharingAuditLogs,
  fetchSharingGrants,
  loadCloudAccount,
  revokeSharingGrant,
  type CloudAccountState,
  type ShareScopeLevel,
  type SharingAuditRecord,
  type SharingGrantRecord,
} from '@/lib/cloudSync';
import { formatDuration } from '@/lib/formatters';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

interface ToggleRowProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

function ToggleRow({ id, label, description, checked, onChange }: ToggleRowProps) {
  return (
    <div className="flex items-start justify-between gap-4 py-4 first:pt-0 last:pb-0">
      <div>
        <label htmlFor={id} className="text-sm font-medium text-slate-100 cursor-pointer">
          {label}
        </label>
        <p className="mt-0.5 text-xs text-slate-400">{description}</p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
          checked ? 'border-indigo-400/50 bg-indigo-500' : 'border-slate-700 bg-slate-800'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  );
}

export function PrivacyPermissionsPage() {
  const {
    sessions,
    settings,
    isDemoMode,
    updateSettings,
    clearDemoSessions,
    restoreDemoSessions,
  } = useDashboard();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const channels = useMemo(() => aggregateByChannel(sessions), [sessions]);
  const [selectedChannelKey, setSelectedChannelKey] = useState('');
  const [scopeLevel, setScopeLevel] = useState<ShareScopeLevel>('aggregate_only');

  const [cloudAccount, setCloudAccount] = useState<CloudAccountState | null>(null);
  const [grants, setGrants] = useState<SharingGrantRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<SharingAuditRecord[]>([]);
  const [shareMessage, setShareMessage] = useState<string | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const activeChannel = useMemo(
    () => channels.find((c) => c.channelKey === selectedChannelKey) ?? channels[0] ?? null,
    [channels, selectedChannelKey],
  );

  const loadSharingData = useCallback(async (account: CloudAccountState) => {
    try {
      const [nextGrants, nextLogs] = await Promise.all([
        fetchSharingGrants(account),
        fetchSharingAuditLogs(account),
      ]);
      setGrants(nextGrants);
      setAuditLogs(nextLogs);
    } catch {
      // Server may be offline locally; keep controls graceful
    }
  }, []);

  useEffect(() => {
    void loadCloudAccount().then((acc) => {
      if (!acc) return;
      setCloudAccount(acc);
      void loadSharingData(acc);
    });
  }, [loadSharingData]);

  async function handleGrantShare() {
    if (!cloudAccount || !activeChannel) return;
    setShareError(null);
    setShareMessage(null);
    setIsBusy(true);
    try {
      await createSharingGrant(cloudAccount, {
        channelId: activeChannel.channelKey,
        channelTitle: activeChannel.channelName,
        scopeLevel,
      });
      await loadSharingData(cloudAccount);
      setShareMessage(`Sharing enabled only for ${activeChannel.channelName}.`);
    } catch (err) {
      setShareError(err instanceof Error ? err.message : 'Unable to grant access');
    } finally {
      setIsBusy(false);
    }
  }

  async function handleRevoke(grantId: string) {
    if (!cloudAccount) return;
    setShareError(null);
    setShareMessage(null);
    setIsBusy(true);
    try {
      await revokeSharingGrant(cloudAccount, grantId);
      await loadSharingData(cloudAccount);
      setShareMessage('Access revoked immediately.');
    } catch (err) {
      setShareError(err instanceof Error ? err.message : 'Unable to revoke grant');
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Privacy &amp; Permissions
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            You decide what gets recorded and which creators can see their channel&apos;s stats.
          </p>
        </div>
        <Badge variant="privacy">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Private by Default
        </Badge>
      </div>

      {/* Plain-English Tracking Switches */}
      <Card>
        <CardHeader>
          <CardTitle>Tracking Controls</CardTitle>
          <CardDescription>
            Nothing is recorded until you turn tracking on. You can pause anytime.
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-slate-800/70">
          <ToggleRow
            id="toggle-tracking"
            label="Turn on YouTube watch tracking"
            description="Records the videos you watch on youtube.com while this switch is on."
            checked={settings.trackingEnabled}
            onChange={(next) => updateSettings({ trackingEnabled: next })}
          />
          <ToggleRow
            id="toggle-shorts"
            label="Include YouTube Shorts"
            description="Save short videos you watch alongside regular videos."
            checked={settings.trackShorts}
            onChange={(next) => updateSettings({ trackShorts: next })}
          />
          <ToggleRow
            id="toggle-visibility"
            label="Pause timer when I switch tabs"
            description="Stops counting watch time when the YouTube tab is hidden."
            checked={settings.pauseWhenTabHidden}
            onChange={(next) => updateSettings({ pauseWhenTabHidden: next })}
          />
          <ToggleRow
            id="toggle-ads"
            label="Skip counting video ads"
            description="Only counts actual creator videos, not ads played before or during a video."
            checked={settings.excludeAds}
            onChange={(next) => updateSettings({ excludeAds: next })}
          />
        </CardContent>
      </Card>

      {/* Clear 2-column promise */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-emerald-300">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              What is saved
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-slate-300">
            <p>• Video title and channel name</p>
            <p>• How many minutes you watched</p>
            <p>• Date and time you watched it</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-rose-300">
              <XCircle className="h-4 w-4" aria-hidden="true" />
              What is never collected
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-slate-300">
            <p>• Your YouTube or Google password</p>
            <p>• Other websites you visit outside YouTube</p>
            <p>• Anything sold or sent to advertisers</p>
          </CardContent>
        </Card>
      </div>

      {/* Phase 5: Channel-Specific Creator Sharing */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Share With a Creator (Channel-Specific)</CardTitle>
              <CardDescription>
                Pick one channel to share only your viewing activity for that creator. You can
                preview exact fields first and revoke anytime.
              </CardDescription>
            </div>
            <Link
              to="/creator"
              className="text-xs font-medium text-indigo-300 hover:text-indigo-200"
            >
              Open Creator Portal →
            </Link>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          {channels.length === 0 ? (
            <p className="text-xs text-slate-400">
              Watch a channel first (or restore sample data) to preview channel sharing.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="share-channel"
                    className="mb-1.5 block text-xs font-medium text-slate-300"
                  >
                    1. Choose channel
                  </label>
                  <select
                    id="share-channel"
                    value={activeChannel?.channelKey ?? ''}
                    onChange={(e) => setSelectedChannelKey(e.target.value)}
                    className="h-9 w-full rounded-lg border border-white/[0.1] bg-slate-950/70 px-3 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
                  >
                    {channels.map((ch) => (
                      <option key={ch.channelKey} value={ch.channelKey}>
                        {ch.channelName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="share-scope"
                    className="mb-1.5 block text-xs font-medium text-slate-300"
                  >
                    2. Choose what to share
                  </label>
                  <select
                    id="share-scope"
                    value={scopeLevel}
                    onChange={(e) => setScopeLevel(e.target.value as ShareScopeLevel)}
                    className="h-9 w-full rounded-lg border border-white/[0.1] bg-slate-950/70 px-3 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="aggregate_only">Totals only (Recommended)</option>
                    <option value="session_summary">Totals + videos watched on this channel</option>
                  </select>
                </div>
              </div>

              {activeChannel ? (
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4 text-xs space-y-2">
                  <div className="flex items-center gap-2 font-medium text-indigo-200">
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Preview: What {activeChannel.channelName} will see</span>
                  </div>
                  <p className="text-slate-300">
                    • Time watched on this channel:{' '}
                    <strong className="text-white">
                      {formatDuration(activeChannel.totalWatchMs)}
                    </strong>{' '}
                    ({activeChannel.sessionCount} sessions across {activeChannel.uniqueVideos}{' '}
                    videos)
                  </p>
                  <p className="text-slate-300">
                    • Scope:{' '}
                    {scopeLevel === 'aggregate_only'
                      ? 'Channel totals only (no video list or timestamps)'
                      : 'Channel totals + which of their videos you watched'}
                  </p>
                  <p className="text-slate-400">
                    • Never shared: your email, password, or any other YouTube channel you watch.
                  </p>
                </div>
              ) : null}

              {!cloudAccount ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-slate-950/60 p-3.5 text-xs text-slate-300">
                  <div className="flex items-center gap-2">
                    <Lock className="h-4 w-4 text-slate-400" aria-hidden="true" />
                    <span>Sign in to Cloud Sync in Settings to grant live creator access.</span>
                  </div>
                  <Link
                    to="/settings"
                    className="rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-400"
                  >
                    Go to Settings
                  </Link>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => void handleGrantShare()}
                    disabled={isBusy || isDemoMode}
                  >
                    {isDemoMode
                      ? 'Granting disabled in Demo Mode'
                      : `Share Only With ${activeChannel?.channelName}`}
                  </Button>
                  {shareMessage ? (
                    <span className="text-xs text-emerald-300">{shareMessage}</span>
                  ) : null}
                  {shareError ? <span className="text-xs text-rose-300">{shareError}</span> : null}
                </div>
              )}
            </div>
          )}

          {/* Active & Past Grants + Audit History */}
          {cloudAccount ? (
            <div className="grid gap-4 border-t border-white/[0.06] pt-4 sm:grid-cols-2">
              <div>
                <h3 className="text-xs font-semibold text-slate-200">Your Sharing Grants</h3>
                {grants.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">No creators have access.</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {grants.map((g) => (
                      <li
                        key={g.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-white/[0.02] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-slate-100">{g.channelTitle}</p>
                          <p className="text-[11px] text-slate-400 capitalize">
                            {g.status} · {g.scopeLevel === 'aggregate_only' ? 'Totals only' : 'Video breakdown'}
                          </p>
                        </div>
                        {g.status === 'active' ? (
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => void handleRevoke(g.id)}
                            disabled={isBusy}
                          >
                            Revoke
                          </Button>
                        ) : (
                          <Badge variant="outline">Revoked</Badge>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <History className="h-3.5 w-3.5 text-indigo-300" aria-hidden="true" />
                  Audit History
                </h3>
                {auditLogs.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">No sharing events recorded yet.</p>
                ) : (
                  <ul className="mt-2 space-y-1.5 text-xs text-slate-400">
                    {auditLogs.slice(0, 6).map((log) => (
                      <li key={log.id} className="flex items-center justify-between gap-2">
                        <span className="truncate text-slate-300">
                          <span className="capitalize">{log.action.replace(/_/g, ' ')}</span> ·{' '}
                          {log.channelId}
                        </span>
                        <span className="shrink-0 text-[11px] text-slate-500">
                          {new Date(log.createdAt).toLocaleDateString()}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Data Deletion Controls */}
      <Card>
        <CardHeader>
          <CardTitle>{isDemoMode ? 'Sample Data Controls' : 'Delete Local History'}</CardTitle>
          <CardDescription>
            {isDemoMode
              ? `Try clearing the ${sessions.length} sample items to see empty states, or restore them.`
              : `Permanently delete all ${sessions.length} locally saved watch sessions from this browser.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2.5">
          {!confirmDelete ? (
            <Button
              variant="danger"
              size="sm"
              onClick={() => setConfirmDelete(true)}
              disabled={sessions.length === 0}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              {isDemoMode ? 'Clear Demo Data' : 'Delete All Local History'}
            </Button>
          ) : (
            <>
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  clearDemoSessions();
                  setConfirmDelete(false);
                }}
              >
                Confirm Delete
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
                Cancel
              </Button>
            </>
          )}

          {isDemoMode ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={restoreDemoSessions}
              disabled={sessions.length > 0}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Restore Demo Data
            </Button>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
