import type { ReactNode } from 'react';
import { Card } from './Card';
import { cn } from '@/lib/cn';

interface StatTileProps {
  label: string;
  value: string;
  hint?: string;
  icon: ReactNode;
  trend?: string;
  trendPositive?: boolean;
  className?: string;
}

export function StatTile({
  label,
  value,
  hint,
  icon,
  trend,
  trendPositive,
  className,
}: StatTileProps) {
  return (
    <Card className={cn('p-4 transition-colors hover:border-slate-700/90', className)}>
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-medium text-slate-400">{label}</span>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/90 text-indigo-300">
          {icon}
        </span>
      </div>
      <div className="mt-2.5 flex items-baseline gap-2.5">
        <span className="text-2xl font-semibold tracking-tight text-white tabular-nums">
          {value}
        </span>
        {trend ? (
          <span
            className={cn(
              'text-xs font-medium tabular-nums',
              trendPositive === undefined
                ? 'text-slate-400'
                : trendPositive
                  ? 'text-emerald-400'
                  : 'text-rose-400',
            )}
          >
            {trend}
          </span>
        ) : null}
      </div>
      {hint ? <p className="mt-1 text-xs text-slate-400">{hint}</p> : null}
    </Card>
  );
}
