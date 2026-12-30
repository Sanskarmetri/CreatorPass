import { useMemo, useState } from 'react';
import { Film, Search } from 'lucide-react';
import {
  aggregateByVideo,
  formatClockDuration,
  formatVideoTitle,
  type ContentType,
} from '@creatorpass/shared';
import { useDashboard } from '@/context/DashboardContext';
import { formatDuration } from '@/lib/formatters';
import { Card, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';

type VideoSort = 'watchTime' | 'completion' | 'recent';

export function VideosPage() {
  const { sessions } = useDashboard();
  const [query, setQuery] = useState('');
  const [format, setFormat] = useState<ContentType | 'all'>('all');
  const [sortBy, setSortBy] = useState<VideoSort>('watchTime');

  const videos = useMemo(() => {
    const base = aggregateByVideo(sessions).filter((v) => {
      if (format !== 'all' && v.contentType !== format) return false;
      const q = query.trim().toLowerCase();
      if (!q) return true;
      const title = formatVideoTitle(v.title, v.videoId);
      return title.toLowerCase().includes(q) || v.channelName.toLowerCase().includes(q);
    });

    return [...base].sort((a, b) => {
      if (sortBy === 'completion') return b.completionRatePct - a.completionRatePct;
      if (sortBy === 'recent') return b.lastWatchedAt.localeCompare(a.lastWatchedAt);
      return b.totalWatchMs - a.totalWatchMs;
    });
  }, [sessions, query, format, sortBy]);

  if (sessions.length === 0) {
    return (
      <EmptyState
        icon={<Film className="h-5 w-5" />}
        title="No videos yet"
        description="Restore sample data in Privacy & Permissions to preview watched videos."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Videos</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Every video you watched and how far through it you got.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title or channel..."
            aria-label="Search videos"
            className="h-10 w-full rounded-lg border border-line-strong bg-card pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus:border-brand"
          />
        </div>

        <select
          value={format}
          onChange={(e) => setFormat(e.target.value as ContentType | 'all')}
          aria-label="Filter video format"
          className="h-10 rounded-lg border border-line-strong bg-card px-3 text-sm text-ink focus:border-brand"
        >
          <option value="all">Videos & Shorts</option>
          <option value="video">Videos only</option>
          <option value="short">Shorts only</option>
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as VideoSort)}
          aria-label="Sort videos"
          className="h-10 rounded-lg border border-line-strong bg-card px-3 text-sm text-ink focus:border-brand"
        >
          <option value="watchTime">Most watched</option>
          <option value="completion">Highest finished %</option>
          <option value="recent">Recently watched</option>
        </select>
      </div>

      <Card>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead className="border-b border-line text-xs text-ink-muted">
              <tr>
                <th className="px-5 py-3 font-medium">Video</th>
                <th className="px-4 py-3 font-medium">Length</th>
                <th className="px-4 py-3 font-medium">Watched</th>
                <th className="px-5 py-3 font-medium text-right">Finished</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {videos.map((v) => (
                <tr key={v.videoId} className="hover:bg-surface">
                  <td className="px-5 py-3.5 max-w-[360px]">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-medium text-ink">
                        {formatVideoTitle(v.title, v.videoId)}
                      </span>
                      {v.contentType === 'short' ? <Badge variant="success">Short</Badge> : null}
                    </div>
                    <p className="mt-0.5 text-xs text-ink-muted">{v.channelName}</p>
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs text-ink-muted tabular-nums">
                    {formatClockDuration(v.videoDurationSec)}
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs text-ink tabular-nums">
                    {formatDuration(v.totalWatchMs)}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <div className="inline-flex items-center gap-2">
                      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-line">
                        <div
                          className="h-full rounded-full bg-accent"
                          style={{ width: `${v.completionRatePct}%` }}
                        />
                      </div>
                      <span className="w-9 text-right font-mono text-xs text-ink-muted tabular-nums">
                        {v.completionRatePct}%
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
