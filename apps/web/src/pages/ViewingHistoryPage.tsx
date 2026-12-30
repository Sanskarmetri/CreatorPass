import { useMemo, useState } from 'react';
import { Clock, Download, Search, Trash2 } from 'lucide-react';
import {
  aggregateByChannel,
  filterSessions,
  formatVideoTitle,
  sessionsToCsv,
  type ContentType,
} from '@creatorpass/shared';
import { useDashboard } from '@/context/DashboardContext';
import { formatDateTime, formatDuration } from '@/lib/formatters';
import { triggerFileDownload } from '@/lib/download';
import { Card, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';

export function ViewingHistoryPage() {
  const { sessions, settings, deleteSession } = useDashboard();
  const [query, setQuery] = useState('');
  const [contentType, setContentType] = useState<ContentType | 'all'>('all');
  const [channelKey, setChannelKey] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const channels = useMemo(() => aggregateByChannel(sessions), [sessions]);

  const filtered = useMemo(
    () =>
      filterSessions(sessions, {
        query,
        contentType,
        channelKey,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      }).sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
    [sessions, query, contentType, channelKey, fromDate, toDate],
  );

  const totalFilteredMs = useMemo(
    () => filtered.reduce((acc, s) => acc + s.activeWatchMs, 0),
    [filtered],
  );

  const hasFilters = Boolean(
    query || contentType !== 'all' || channelKey !== 'all' || fromDate || toDate,
  );

  function resetFilters() {
    setQuery('');
    setContentType('all');
    setChannelKey('all');
    setFromDate('');
    setToDate('');
  }

  function handleExportCsv() {
    triggerFileDownload('creatorpass-history.csv', sessionsToCsv(filtered), 'text/csv;charset=utf-8');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Viewing History</h1>
          <p className="mt-1 text-sm text-ink-muted">Every video you watched, newest first.</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-xs text-ink-muted">
            {filtered.length} videos ·{' '}
            <span className="font-mono text-brand">{formatDuration(totalFilteredMs)}</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export CSV
          </Button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by video or channel..."
            aria-label="Search viewing history"
            className="h-10 w-full rounded-lg border border-line-strong bg-card pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus:border-brand"
          />
        </div>

        <select
          value={channelKey}
          onChange={(e) => setChannelKey(e.target.value)}
          aria-label="Filter by channel"
          className="h-10 rounded-lg border border-line-strong bg-card px-3 text-sm text-ink focus:border-brand"
        >
          <option value="all">All channels</option>
          {channels.map((ch) => (
            <option key={ch.channelKey} value={ch.channelKey}>
              {ch.channelName}
            </option>
          ))}
        </select>

        <select
          value={contentType}
          onChange={(e) => setContentType(e.target.value as ContentType | 'all')}
          aria-label="Filter by content type"
          className="h-10 rounded-lg border border-line-strong bg-card px-3 text-sm text-ink focus:border-brand"
        >
          <option value="all">Videos & Shorts</option>
          <option value="video">Videos only</option>
          <option value="short">Shorts only</option>
        </select>

        <input
          type="date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          aria-label="From date"
          className="h-10 rounded-lg border border-line-strong bg-card px-3 text-xs text-ink focus:border-brand"
        />

        <input
          type="date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          aria-label="To date"
          className="h-10 rounded-lg border border-line-strong bg-card px-3 text-xs text-ink focus:border-brand"
        />
      </div>

      {hasFilters ? (
        <div>
          <button
            type="button"
            onClick={resetFilters}
            className="text-xs font-medium text-brand hover:text-brand-hover cursor-pointer"
          >
            Clear all filters
          </button>
        </div>
      ) : null}

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Clock className="h-5 w-5" />}
          title="No videos match that search"
          description="Try clearing your search or picking a different date range."
        />
      ) : (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-line text-xs text-ink-muted">
                <tr>
                  <th className="px-5 py-3 font-medium">Video</th>
                  <th className="px-4 py-3 font-medium">Channel</th>
                  <th className="px-4 py-3 font-medium">Watched</th>
                  <th className="px-4 py-3 font-medium">When</th>
                  <th className="px-4 py-3 font-medium text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map((s) => (
                  <tr
                    key={s.id}
                    className={
                      settings.compactMode
                        ? 'hover:bg-surface [&>td]:py-2.5'
                        : 'hover:bg-surface [&>td]:py-3.5'
                    }
                  >
                    <td className="px-5 max-w-[320px]">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-medium text-ink">
                          {formatVideoTitle(s.title, s.videoId)}
                        </span>
                        {s.contentType === 'short' ? (
                          <Badge variant="success">Short</Badge>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 text-ink-muted">{s.channelName}</td>
                    <td className="px-4 font-mono text-xs text-ink tabular-nums">
                      {formatDuration(s.activeWatchMs)}
                    </td>
                    <td className="px-4 text-xs text-ink-muted">
                      {formatDateTime(s.startedAt, settings.dateFormat)}
                    </td>
                    <td className="px-4 text-right">
                      <button
                        type="button"
                        onClick={() => deleteSession(s.id)}
                        aria-label={`Remove ${formatVideoTitle(s.title, s.videoId)} from history`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-muted hover:bg-danger-tint hover:text-danger cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
