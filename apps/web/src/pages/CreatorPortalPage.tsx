import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Award, CheckCircle2, Lock, RefreshCw, Trash2 } from 'lucide-react';
import {
  deleteCreatorProfile,
  fetchCreatorAnalytics,
  fetchCreatorProfile,
  loadCloudAccount,
  verifyCreatorChannel,
  type CloudAccountState,
  type CreatorAnalyticsResponse,
  type CreatorProfileRecord,
} from '@/lib/cloudSync';
import { formatDuration } from '@/lib/formatters';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

export function CreatorPortalPage() {
  const [cloudAccount, setCloudAccount] = useState<CloudAccountState | null>(null);
  const [profile, setProfile] = useState<CreatorProfileRecord | null>(null);
  const [analytics, setAnalytics] = useState<CreatorAnalyticsResponse | null>(null);
  const [oauthToken, setOauthToken] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const loadCreatorState = useCallback(async (account: CloudAccountState) => {
    try {
      const nextProfile = await fetchCreatorProfile(account);
      setProfile(nextProfile);
      if (nextProfile) {
        const nextAnalytics = await fetchCreatorAnalytics(account);
        setAnalytics(nextAnalytics);
      } else {
        setAnalytics(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach CreatorPass API');
    }
  }, []);

  useEffect(() => {
    void loadCloudAccount().then((acc) => {
      setCloudAccount(acc);
      if (acc) void loadCreatorState(acc);
    });
  }, [loadCreatorState]);

  async function handleVerify(e: FormEvent) {
    e.preventDefault();
    if (!cloudAccount) return;
    setError(null);
    setIsBusy(true);
    try {
      await verifyCreatorChannel(cloudAccount, oauthToken);
      setOauthToken('');
      await loadCreatorState(cloudAccount);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setIsBusy(false);
    }
  }

  async function handleDisconnect() {
    if (!cloudAccount) return;
    setError(null);
    setIsBusy(true);
    try {
      await deleteCreatorProfile(cloudAccount);
      setProfile(null);
      setAnalytics(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to disconnect channel');
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Creator Portal</h1>
          <p className="mt-1 text-sm text-slate-400">
            Verify ownership of your YouTube channel to view insights viewers explicitly shared
            with you.
          </p>
        </div>
        {profile ? (
          <Badge variant="privacy">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Verified: {profile.channelTitle}
          </Badge>
        ) : (
          <Badge variant="outline">Not verified</Badge>
        )}
      </div>

      {!cloudAccount ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-slate-400" aria-hidden="true" />
              Cloud Account Required
            </CardTitle>
            <CardDescription>
              Sign in to your CreatorPass Cloud Sync account in Settings to verify a creator
              channel and view viewer-consented channel analytics.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              to="/settings"
              className="inline-flex rounded-lg bg-indigo-500 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-400"
            >
              Open Settings
            </Link>
          </CardContent>
        </Card>
      ) : !profile ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Award className="h-4 w-4 text-indigo-300" aria-hidden="true" />
              Verify YouTube Channel Ownership
            </CardTitle>
            <CardDescription>
              Paste a Google OAuth token with <code className="text-indigo-300">youtube.readonly</code>{' '}
              scope. The backend verifies ownership directly with YouTube (
              <code className="text-slate-300">channels.list?mine=true</code>) and never accepts
              unverified channel claims.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleVerify(e)} className="space-y-3">
              <input
                type="password"
                value={oauthToken}
                onChange={(e) => setOauthToken(e.target.value)}
                placeholder="YouTube OAuth access token (youtube.readonly)"
                aria-label="YouTube OAuth access token"
                required
                className="h-9 w-full rounded-lg border border-white/[0.1] bg-slate-950/70 px-3 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
              <Button type="submit" variant="primary" size="sm" disabled={isBusy}>
                Verify My Channel
              </Button>
            </form>
            {error ? (
              <p role="alert" className="mt-3 text-xs text-rose-300">
                {error}
              </p>
            ) : null}
          </CardContent>
        </Card>
      ) : (
        <>
          <Card className="grid divide-y divide-slate-800/80 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="p-5">
              <p className="text-xs text-slate-400">Contributing Viewers</p>
              <p className="mt-2 text-3xl font-semibold text-white tabular-nums">
                {analytics?.contributingViewers ?? 0}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {analytics?.activeGrantCount ?? 0} active sharing grants
              </p>
            </div>

            <div className="p-5">
              <p className="text-xs text-slate-400">Shared Watch Time</p>
              <p className="mt-2 text-3xl font-semibold text-white tabular-nums">
                {formatDuration(analytics?.totalSharedWatchMs ?? 0)}
              </p>
              <p className="mt-1 text-xs text-slate-400">Only from viewers who opted in</p>
            </div>

            <div className="p-5">
              <p className="text-xs text-slate-400">Shared Sessions</p>
              <p className="mt-2 text-3xl font-semibold text-white tabular-nums">
                {analytics?.totalSharedSessions ?? 0}
              </p>
              <p className="mt-1 text-xs text-slate-400">Scoped strictly to {profile.channelTitle}</p>
            </div>
          </Card>

          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle>Top Shared Videos</CardTitle>
                <CardDescription>
                  Includes videos only from viewers who selected &ldquo;Totals + videos watched&rdquo;
                </CardDescription>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void loadCreatorState(cloudAccount)}
                  disabled={isBusy}
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Refresh
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => void handleDisconnect()}
                  disabled={isBusy}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Disconnect Channel
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {!analytics || analytics.topVideos.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No video-level data shared yet. Viewers can choose to share totals only or
                  video breakdowns from Privacy &amp; Permissions.
                </p>
              ) : (
                <div className="divide-y divide-slate-800/70">
                  {analytics.topVideos.map((v) => (
                    <div
                      key={v.videoId}
                      className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-100">{v.title}</p>
                        <p className="text-xs text-slate-400">{v.sessionCount} shared sessions</p>
                      </div>
                      <span className="shrink-0 font-mono text-xs text-slate-300 tabular-nums">
                        {formatDuration(v.totalWatchMs)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
