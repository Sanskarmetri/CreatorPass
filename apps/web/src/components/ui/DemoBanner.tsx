import { Info } from 'lucide-react';
import { Badge } from './Badge';

export function DemoBanner() {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning-border bg-warning-tint px-4 py-2 text-xs text-warning"
    >
      <div className="flex items-center gap-2">
        <Info className="h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
        <span>
          Showing <strong>sample watch history</strong> so you can explore the design. Install the
          CreatorPass Chrome extension and enable tracking to record your real YouTube watch
          history. Sample data is never synced to the cloud.
        </span>
      </div>
      <Badge variant="demo">SAMPLE DEMO DATA</Badge>
    </div>
  );
}
