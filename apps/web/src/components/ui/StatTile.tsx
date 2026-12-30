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
    <Card className={cn('p-4 transition-colors hover:border-line-strong', className)}>
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-medium text-ink-muted">{label}</span>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-brand-border bg-brand-tint text-brand">
          {icon}
        </span>
      </div>
      <div className="mt-2.5 flex items-baseline gap-2.5">
        <span className="text-2xl font-semibold tracking-tight text-ink tabular-nums">{value}</span>
        {trend ? (
          <span
            className={cn(
              'text-xs font-medium tabular-nums',
              trendPositive === undefined
                ? 'text-ink-muted'
                : trendPositive
                  ? 'text-success'
                  : 'text-danger',
            )}
          >
            {trend}
          </span>
        ) : null}
      </div>
      {hint ? <p className="mt-1 text-xs text-ink-muted">{hint}</p> : null}
    </Card>
  );
}
