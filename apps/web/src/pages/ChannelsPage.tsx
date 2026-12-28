import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Search, Users, X } from 'lucide-react';
import { aggregateByChannel, aggregateByVideo } from '@creatorpass/shared';
import { useDashboard } from '@/context/DashboardContext';
import { formatDuration, formatShortDate } from '@/lib/formatters';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';

type ChannelSort = 'watchTime' | 'videos' | 'recent';

export function ChannelsPage() {
  const { sessions } = useDashboard();
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<ChannelSort>('watchTime');
  const [selectedChannelKey, setSelectedChannelKey] = useState<string | null>(null);

  const channels = useMemo(() => {
    const base = aggregateByChannel(sessions).filter((c) =>
      c.channelName.toLowerCase().includes(query.trim().toLowerCase()),
    );
    return [...base].sort((a, b) => {
      if (sortBy === 'videos') return b.uniqueVideos - a.uniqueVideos;
      if (sortBy === 'recent') return b.lastWatchedAt.localeCompare(a.lastWatchedAt);
      return b.totalWatchMs - a.totalWatchMs;
    });
  }, [sessions, query, sortBy]);

  const selectedChannel = useMemo(
    () => channels.find((c) => c.channelKey === selectedChannelKey) ?? null,
    [channels, selectedChannelKey],
  );

  const selectedChannelVideos = useMemo(() => {
    if (!selectedChannel) return [];
    const scoped = sessions.filter((s) => s.channelKey === selectedChannel.channelKey);
    return aggregateByVideo(scoped);
  }, [sessions, selectedChannel]);

  if (sessions.length === 0) {
    return (
      <EmptyState
        icon={<Users className="h-5 w-5" />}
        title="No channels yet"
        description="Watch videos with tracking turned on, or restore sample data in Privacy & Permissions."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">Channels</h1>
        <p className="mt-1 text-sm text-slate-400">
          How much time you spent watching each YouTube creator. Click a channel for its videos.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Top Creators</CardTitle>
          <CardDescription>Minutes watched per channel</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={channels.slice(0, 6).map((c) => ({
                  name: c.channelName,
                  minutes: Math.round(c.totalWatchMs / 60000),
                }))}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 20, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" horizontal={false} />
                <XAxis type="number" stroke="#64748b" fontSize={11} unit="m" axisLine={false} tickLine={false} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={130}
                  stroke="#cbd5e1"
                  fontSize={12}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f131c',
                    borderColor: 'rgba(148,163,184,0.2)',
                    borderRadius: '0.75rem',
                    fontSize: '12px',
                    color: '#f1f5f9',
                  }}
                  formatter={(value: number) => [`${value} min`, 'Watched']}
                />
                <Bar dataKey="minutes" fill="#818cf8" radius={[0, 6, 6, 0]} maxBarSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {selectedChannel ? (
        <Card className="border-indigo-500/35">
          <CardHeader className="flex-row items-start justify-between gap-4">
            <div>
              <CardTitle>{selectedChannel.channelName} — Channel Report</CardTitle>
              <CardDescription>
                {formatDuration(selectedChannel.totalWatchMs)} total ·{' '}
                {selectedChannel.uniqueVideos} videos · {selectedChannel.sessionCount} sessions
              </CardDescription>
            </div>
            <button
              type="button"
              onClick={() => setSelectedChannelKey(null)}
              aria-label="Close channel report"
              className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </CardHeader>
          <CardContent className="divide-y divide-slate-800/70">
            {selectedChannelVideos.map((v) => (
              <div
                key={v.videoId}
                className="flex items-center justify-between gap-4 py-2.5 first:pt-0 last:pb-0 text-xs"
              >
                <span className="truncate font-medium text-slate-100">{v.title}</span>
                <span className="shrink-0 font-mono text-slate-300 tabular-nums">
                  {formatDuration(v.totalWatchMs)} ({v.completionRatePct}%)
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 sm:max-w-xs">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a channel..."
            aria-label="Filter creators"
            className="h-9 w-full rounded-lg border border-slate-800 bg-[#0f131c] pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as ChannelSort)}
          aria-label="Sort channels"
          className="h-9 rounded-lg border border-slate-800 bg-[#0f131c] px-3 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
        >
          <option value="watchTime">Most watched</option>
          <option value="videos">Most videos</option>
          <option value="recent">Recently watched</option>
        </select>
      </div>

      <Card>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full min-w-[540px] text-left text-sm">
            <thead className="border-b border-slate-800/80 text-xs text-slate-400">
              <tr>
                <th className="px-5 py-3 font-medium">Channel</th>
                <th className="px-4 py-3 font-medium">Time Watched</th>
                <th className="px-4 py-3 font-medium">Videos</th>
                <th className="px-5 py-3 font-medium text-right">Last Watched</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {channels.map((c) => {
                const isSelected = c.channelKey === selectedChannelKey;
                return (
                  <tr
                    key={c.channelKey}
                    onClick={() => setSelectedChannelKey(isSelected ? null : c.channelKey)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-indigo-500/10' : 'hover:bg-slate-800/30'
                    }`}
                  >
                    <td className="px-5 py-3.5 font-medium text-slate-100">{c.channelName}</td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-200 tabular-nums">
                      {formatDuration(c.totalWatchMs)}{' '}
                      <span className="text-slate-500">({c.shareOfTotalPct}%)</span>
                    </td>
                    <td className="px-4 py-3.5 text-slate-300 tabular-nums">{c.uniqueVideos}</td>
                    <td className="px-5 py-3.5 text-right text-xs text-slate-400">
                      {formatShortDate(c.lastWatchedAt)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
