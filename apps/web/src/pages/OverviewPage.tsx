import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Clock, Film, ShieldCheck, Users } from 'lucide-react';
import {
  aggregateByChannel,
  aggregateByVideo,
  aggregateDailySeries,
  computeOverviewStats,
  filterSessions,
  formatVideoTitle,
} from '@creatorpass/shared';
import { useDashboard } from '@/context/DashboardContext';
import { formatDateTime, formatDuration } from '@/lib/formatters';
import {
  CHART_COLORS,
  CHART_TOOLTIP_ITEM_STYLE,
  CHART_TOOLTIP_LABEL_STYLE,
  CHART_TOOLTIP_STYLE,
} from '@/lib/theme';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';

type RangePreset = '7d' | '30d' | 'all' | 'custom';

function shiftDaysIso(anchorMs: number, days: number): string {
  return new Date(anchorMs - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function OverviewPage() {
  const { sessions, settings, isDemoMode, isLoading } = useDashboard();
  const [range, setRange] = useState<RangePreset>('30d');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  const anchorMs = useMemo(() => {
    if (!isDemoMode || sessions.length === 0) return Date.now();
    const newest = sessions.reduce(
      (max, s) => (s.startedAt > max ? s.startedAt : max),
      sessions[0]!.startedAt,
    );
    return new Date(newest).getTime();
  }, [isDemoMode, sessions]);

  const scopedSessions = useMemo(() => {
    if (range === 'all') return sessions;
    if (range === 'custom') {
      return filterSessions(sessions, {
        fromDate: customFrom || undefined,
        toDate: customTo || undefined,
      });
    }
    const days = range === '7d' ? 6 : 29;
    return filterSessions(sessions, { fromDate: shiftDaysIso(anchorMs, days) });
  }, [sessions, range, customFrom, customTo, anchorMs]);

  const stats = useMemo(() => computeOverviewStats(scopedSessions), [scopedSessions]);
  const dailySeries = useMemo(() => aggregateDailySeries(scopedSessions), [scopedSessions]);
  const topChannels = useMemo(
    () => aggregateByChannel(scopedSessions).slice(0, 4),
    [scopedSessions],
  );
  const topVideos = useMemo(() => aggregateByVideo(scopedSessions).slice(0, 4), [scopedSessions]);
  const recentActivity = useMemo(
    () => [...scopedSessions].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 4),
    [scopedSessions],
  );

  if (isLoading) {
    return (
      <div className="py-12 text-center text-sm text-ink-muted">Loading your watch history...</div>
    );
  }

  if (sessions.length === 0) {
    return (
      <EmptyState
        icon={<Clock className="h-5 w-5" />}
        title="No watch history yet"
        description={
          isDemoMode
            ? 'You cleared the sample data. Go to Privacy & Permissions to bring it back anytime.'
            : settings.trackingEnabled
              ? 'Tracking is on! Watch any video on YouTube and it will appear here automatically.'
              : 'Turn on YouTube watch tracking in Privacy & Permissions to start recording your personal history.'
        }
        action={
          !isDemoMode ? (
            <Link
              to="/privacy"
              className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-xs font-medium text-on-brand hover:bg-brand-hover"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Open Privacy &amp; Permissions
            </Link>
          ) : undefined
        }
      />
    );
  }

  return (
    <div className="space-y-8">
      {/* Header + Date Range Switch */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Overview</h1>
          <p className="mt-1 text-sm text-ink-muted">
            A simple summary of what you watched on YouTube.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Time range"
            className="inline-flex rounded-lg border border-line bg-surface p-1"
          >
            {(
              [
                { id: '7d', label: '7 days' },
                { id: '30d', label: '30 days' },
                { id: 'all', label: 'All time' },
                { id: 'custom', label: 'Custom' },
              ] as const
            ).map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setRange(option.id)}
                aria-pressed={range === option.id}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  range === option.id
                    ? 'bg-brand text-on-brand'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          {range === 'custom' ? (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                aria-label="Custom start date"
                className="h-8 rounded-lg border border-line-strong bg-card px-2 text-xs text-ink focus:border-brand"
              />
              <span className="text-xs text-ink-muted">to</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                aria-label="Custom end date"
                className="h-8 rounded-lg border border-line-strong bg-card px-2 text-xs text-ink focus:border-brand"
              />
            </div>
          ) : null}
        </div>
      </div>

      {/* Single Clean Summary Strip */}
      <Card className="grid divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="p-5">
          <div className="flex items-center gap-2 text-xs font-medium text-ink-muted">
            <Clock className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
            <span>Time Watched</span>
          </div>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-ink tabular-nums">
            {formatDuration(stats.totalWatchMs)}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Only counts time while playing</p>
        </div>

        <div className="p-5">
          <div className="flex items-center gap-2 text-xs font-medium text-ink-muted">
            <Film className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
            <span>Videos Watched</span>
          </div>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-ink tabular-nums">
            {stats.uniqueVideos}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            Across {stats.totalSessions} watch sessions
          </p>
        </div>

        <div className="p-5">
          <div className="flex items-center gap-2 text-xs font-medium text-ink-muted">
            <Users className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
            <span>Channels Watched</span>
          </div>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-ink tabular-nums">
            {stats.uniqueChannels}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Most watched topic: {stats.topCategory}</p>
        </div>
      </Card>

      {/* Daily Watch Time Chart */}
      <Card>
        <CardHeader>
          <CardTitle>Daily Watch Time</CardTitle>
          <CardDescription>Minutes you spent watching YouTube each day</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailySeries} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke={CHART_COLORS.axis}
                  tick={{ fill: CHART_COLORS.axis }}
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke={CHART_COLORS.axis}
                  tick={{ fill: CHART_COLORS.axis }}
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  unit="m"
                />
                <Tooltip
                  contentStyle={CHART_TOOLTIP_STYLE}
                  labelStyle={CHART_TOOLTIP_LABEL_STYLE}
                  itemStyle={CHART_TOOLTIP_ITEM_STYLE}
                  formatter={(value: number) => [`${value} min`, 'Watched']}
                />
                <Bar
                  dataKey="watchMinutes"
                  fill={CHART_COLORS.primary}
                  radius={[6, 6, 0, 0]}
                  maxBarSize={36}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Top Channels + Recently Watched */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Top Channels</CardTitle>
              <CardDescription>Who you watched the most</CardDescription>
            </div>
            <Link
              to="/channels"
              className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:text-brand-hover"
            >
              See all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="space-y-4">
            {topChannels.map((ch) => (
              <div key={ch.channelKey} className="space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-ink">{ch.channelName}</span>
                  <span className="font-mono text-xs text-ink-muted tabular-nums">
                    {formatDuration(ch.totalWatchMs)}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-line">
                  <div
                    className="h-full rounded-full bg-accent"
                    style={{ width: `${Math.max(6, ch.shareOfTotalPct)}%` }}
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Recently Watched</CardTitle>
              <CardDescription>Your latest videos</CardDescription>
            </div>
            <Link
              to="/history"
              className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:text-brand-hover"
            >
              Full history <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="divide-y divide-line">
            {recentActivity.map((session) => (
              <div
                key={session.id}
                className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">
                    {formatVideoTitle(session.title, session.videoId)}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {session.channelName} · {formatDateTime(session.startedAt, settings.dateFormat)}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-xs text-ink-muted tabular-nums">
                  {formatDuration(session.activeWatchMs)}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Most-Watched Videos */}
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div>
            <CardTitle>Most-Watched Videos</CardTitle>
            <CardDescription>Videos you spent the most time on</CardDescription>
          </div>
          <Link
            to="/videos"
            className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:text-brand-hover"
          >
            All videos <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </CardHeader>
        <CardContent className="divide-y divide-line">
          {topVideos.map((vid) => (
            <div
              key={vid.videoId}
              className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-ink">
                  {formatVideoTitle(vid.title, vid.videoId)}
                </p>
                <p className="mt-0.5 text-xs text-ink-muted">{vid.channelName}</p>
              </div>
              <span className="shrink-0 font-mono text-xs text-ink-muted tabular-nums">
                {formatDuration(vid.totalWatchMs)}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
