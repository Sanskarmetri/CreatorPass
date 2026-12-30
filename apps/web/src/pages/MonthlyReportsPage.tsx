import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CalendarRange, Download } from 'lucide-react';
import {
  aggregateByChannel,
  aggregateByVideo,
  aggregateMonthlyReports,
  formatVideoTitle,
  sessionsToCsv,
} from '@creatorpass/shared';
import { useDashboard } from '@/context/DashboardContext';
import { formatDuration } from '@/lib/formatters';
import {
  CHART_COLORS,
  CHART_TOOLTIP_ITEM_STYLE,
  CHART_TOOLTIP_LABEL_STYLE,
  CHART_TOOLTIP_STYLE,
} from '@/lib/theme';
import { triggerFileDownload } from '@/lib/download';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';

export function MonthlyReportsPage() {
  const { sessions } = useDashboard();
  const reports = useMemo(() => aggregateMonthlyReports(sessions), [sessions]);
  const [selectedMonth, setSelectedMonth] = useState<string>('');

  const activeReport = useMemo(() => {
    if (reports.length === 0) return null;
    return reports.find((r) => r.monthKey === selectedMonth) ?? reports[0]!;
  }, [reports, selectedMonth]);

  const monthSessions = useMemo(() => {
    if (!activeReport) return [];
    return sessions.filter((s) => s.startedAt.startsWith(activeReport.monthKey));
  }, [sessions, activeReport]);

  const monthTopChannels = useMemo(
    () => aggregateByChannel(monthSessions).slice(0, 4),
    [monthSessions],
  );

  const monthTopVideos = useMemo(
    () => aggregateByVideo(monthSessions).slice(0, 4),
    [monthSessions],
  );

  if (!activeReport) {
    return (
      <EmptyState
        icon={<CalendarRange className="h-5 w-5" />}
        title="No monthly reports yet"
        description="Monthly summaries appear once you have watched some videos."
      />
    );
  }

  function handleExportMonthCsv() {
    if (!activeReport) return;
    triggerFileDownload(
      `creatorpass-${activeReport.monthKey}.csv`,
      sessionsToCsv(monthSessions),
      'text/csv;charset=utf-8',
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Monthly Reports</h1>
          <p className="mt-1 text-sm text-ink-muted">
            In <strong className="text-ink">{activeReport.label}</strong>, you watched{' '}
            <strong className="text-ink">{formatDuration(activeReport.totalWatchMs)}</strong>{' '}
            across {activeReport.uniqueVideos} videos.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={activeReport.monthKey}
            onChange={(e) => setSelectedMonth(e.target.value)}
            aria-label="Select month"
            className="h-10 rounded-lg border border-line-strong bg-card px-3 text-sm text-ink focus:border-brand"
          >
            {reports.map((r) => (
              <option key={r.monthKey} value={r.monthKey}>
                {r.label}
              </option>
            ))}
          </select>
          <Button variant="outline" size="sm" onClick={handleExportMonthCsv}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export Month CSV
          </Button>
        </div>
      </div>

      {/* 3-stat strip */}
      <Card className="grid divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="p-5">
          <p className="text-xs text-ink-muted">Total Watch Time</p>
          <p className="mt-2 text-2xl font-semibold text-ink tabular-nums">
            {formatDuration(activeReport.totalWatchMs)}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {activeReport.deltaFromPreviousPct === null
              ? 'First recorded month'
              : `${activeReport.deltaFromPreviousPct > 0 ? '+' : ''}${activeReport.deltaFromPreviousPct}% vs previous month`}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs text-ink-muted">Daily Average</p>
          <p className="mt-2 text-2xl font-semibold text-ink tabular-nums">
            {activeReport.avgDailyMinutes} min
          </p>
          <p className="mt-1 text-xs text-ink-muted">On days you watched YouTube</p>
        </div>

        <div className="p-5">
          <p className="text-xs text-ink-muted">Favorite Channel</p>
          <p className="mt-2 truncate text-xl font-semibold text-ink">
            {activeReport.topChannelName}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Top topic: {activeReport.topCategory}</p>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Month-by-Month Watch Time</CardTitle>
            <CardDescription>Total minutes watched each month</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={[...reports].reverse().map((r) => ({
                    month: r.label,
                    minutes: Math.round(r.totalWatchMs / 60000),
                  }))}
                  margin={{ top: 8, right: 12, left: -14, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={CHART_COLORS.grid}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="month"
                    stroke={CHART_COLORS.axis}
                    tick={{ fill: CHART_COLORS.axis }}
                    fontSize={11}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    stroke={CHART_COLORS.axis}
                    tick={{ fill: CHART_COLORS.axis }}
                    fontSize={11}
                    unit="m"
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={CHART_TOOLTIP_STYLE}
                    labelStyle={CHART_TOOLTIP_LABEL_STYLE}
                    itemStyle={CHART_TOOLTIP_ITEM_STYLE}
                    formatter={(value: number) => [`${value} min`, 'Watched']}
                  />
                  <Bar
                    dataKey="minutes"
                    fill={CHART_COLORS.primary}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={52}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Top Channels in {activeReport.label.split(' ')[0]}</CardTitle>
            <CardDescription>Most watched this month</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3.5">
            {monthTopChannels.map((ch) => (
              <div key={ch.channelKey} className="flex items-center justify-between text-sm">
                <span className="truncate font-medium text-ink">{ch.channelName}</span>
                <span className="font-mono text-xs text-ink-muted tabular-nums">
                  {formatDuration(ch.totalWatchMs)}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Top Videos in {activeReport.label}</CardTitle>
          <CardDescription>Videos you spent the most time watching this month</CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-line">
          {monthTopVideos.map((v) => (
            <div
              key={v.videoId}
              className="flex items-center justify-between gap-4 py-2.5 first:pt-0 last:pb-0 text-sm"
            >
              <div className="min-w-0">
                <p className="truncate font-medium text-ink">
                  {formatVideoTitle(v.title, v.videoId)}
                </p>
                <p className="text-xs text-ink-muted">{v.channelName}</p>
              </div>
              <span className="shrink-0 font-mono text-xs text-ink-muted tabular-nums">
                {formatDuration(v.totalWatchMs)}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
