import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

type BadgeVariant = 'default' | 'demo' | 'privacy' | 'success' | 'warning' | 'outline';

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  default: 'border-slate-700/80 bg-slate-800/70 text-slate-200',
  demo: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  privacy: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  success: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
  warning: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
  outline: 'border-slate-700 bg-transparent text-slate-300',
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
