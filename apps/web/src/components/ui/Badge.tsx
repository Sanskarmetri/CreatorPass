import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

type BadgeVariant = 'default' | 'demo' | 'privacy' | 'success' | 'warning' | 'outline';

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  default: 'border-line bg-surface text-ink',
  demo: 'border-warning-border bg-warning-tint text-warning',
  privacy: 'border-success-border bg-success-tint text-success',
  success: 'border-success-border bg-success-tint text-success',
  warning: 'border-warning-border bg-warning-tint text-warning',
  outline: 'border-line-strong bg-card text-ink',
};

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

export function Badge({ className, variant = 'default', ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide',
        VARIANT_CLASSES[variant],
        className,
      )}
      {...props}
    />
  );
}
