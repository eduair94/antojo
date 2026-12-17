import { Legend, RowLabel } from './chart-parts';

export interface DivergingRow {
  key: string;
  label: string;
  href?: string;
  detail?: string;
  /** Distance from the baseline: negative goes left, positive right. */
  delta: number;
  /** Printed at the end of the row, signed ("+12 %", "−8 %"). */
  display: string;
  hint?: string;
}

/**
 * Bars that grow left or right of a middle line (the baseline: a citywide
 * median, no change). Below and above use two opposite hues; the signed number
 * on each row says the same without color.
 */
export function DivergingBars({ rows, label, below, above }: { rows: DivergingRow[]; label: string; below: string; above: string }) {
  const reach = Math.max(...rows.map((row) => Math.abs(row.delta)), 1);
  return (
    <div>
      <Legend
        className="mb-4"
        items={[
          { swatch: <span className="size-3 rounded-[3px] bg-chart-4" aria-hidden="true" />, label: below },
          { swatch: <span className="size-3 rounded-[3px] bg-chart-1" aria-hidden="true" />, label: above },
        ]}
      />
      <ul aria-label={label} className="space-y-3">
        {rows.map((row) => {
          const width = `${((Math.abs(row.delta) / reach) * 50).toFixed(2)}%`;
          return (
            <li key={row.key} title={row.hint} className="grid gap-x-4 gap-y-1 sm:grid-cols-[minmax(0,15rem)_1fr] sm:items-center">
              <RowLabel label={row.label} href={row.href} detail={row.detail} />
              <div className="flex items-center gap-3">
                <div className="relative h-3 flex-1" aria-hidden="true">
                  <span className="absolute inset-y-[-4px] left-1/2 w-px bg-muted-foreground/60" />
                  {row.delta < 0 ? (
                    <span className="absolute inset-y-0 rounded-l-[4px] bg-chart-4" style={{ right: '50%', width }} />
                  ) : row.delta > 0 ? (
                    <span className="absolute inset-y-0 left-1/2 rounded-r-[4px] bg-chart-1" style={{ width }} />
                  ) : null}
                </div>
                <span className="tabular w-16 shrink-0 text-right text-sm font-semibold">{row.display}</span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
