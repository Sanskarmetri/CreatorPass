import { Info } from 'lucide-react';
import { Badge } from './Badge';

export function DemoBanner() {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/20 bg-amber-500/[0.05] px-4 py-2 text-xs text-amber-200/90"
    >
      <div className="flex items-center gap-2">
        <Info className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
        <span>
          Showing <strong>sample watch history</strong> so you can explore the design. Your real
          YouTube data connects in Phase 2.
        </span>
      </div>
      <Badge variant="demo">SAMPLE DEMO DATA</Badge>
    </div>
  );
}
