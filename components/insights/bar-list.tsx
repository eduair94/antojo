import { RowLabel } from './chart-parts';

export interface BarRow {
  key: string;
  label: string;
  href?: string;
  /** Second line under the name: sample size, range. */
  detail?: string;
  value: number;
  /** The value as printed at the end of the row. */
  display: string;
  /** Extra words for the hover hint; the visible text already carries the numbers. */
  hint?: string;
}

/**
 * Ranked horizontal bars, one hue, one per row, sharing one scale from zero.
 * With `track`, every bar sits on its whole (a meter list: progress against a
 * limit). On phones the bar drops under the name.
 */
export function BarList({ rows, label, max, track = false }: { rows: BarRow[]; label: string; max?: number; track?: boolean }) {
  const top = max ?? Math.max(...rows.map((row) => row.value), 0);
  return (
    <ul aria-label={label} className="space-y-3">
      {rows.map((row) => {
        const share = top > 0 ? Math.min(1, Math.max(0, row.value / top)) : 0;
        return (
          <li key={row.key} title={row.hint} className="grid gap-x-4 gap-y-1 sm:grid-cols-[minmax(0,15rem)_1fr] sm:items-center">
            <RowLabel label={row.label} href={row.href} detail={row.detail} />
            <div className="flex items-center gap-3">
              <div className={track ? 'h-3 flex-1 rounded-[4px] bg-muted' : 'h-3 flex-1'} aria-hidden="true">
                {share > 0 ? <div className="h-full rounded-r-[4px] bg-chart-2" style={{ width: `max(${(share * 100).toFixed(2)}%, 2px)` }} /> : null}
              </div>
              <span className="tabular w-16 shrink-0 text-right text-sm font-semibold">{row.display}</span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
