import Link from 'next/link';
import type { HeatLevel } from '@/lib/insights';
import { cn } from '@/lib/utils';
import { Legend } from './chart-parts';

export interface HeatCell {
  value: number;
  display: string;
  level: HeatLevel;
  href?: string;
  hint?: string;
}

export interface HeatRow {
  key: string;
  label: string;
  href?: string;
  cells: HeatCell[];
}

/** One hue, lighter to darker as the value grows; the darkest step takes light text. */
const SHADES: Record<HeatLevel, string> = {
  0: 'text-muted-foreground',
  1: 'bg-chart-2/10',
  2: 'bg-chart-2/25',
  3: 'bg-chart-2/50',
  4: 'bg-chart-2 text-primary-foreground',
};

/**
 * A table whose cells are shaded by their value (a heat map that stays a real
 * table: every number is printed, so the shade only helps the eye). Scrolls
 * sideways on phones with the row names in view.
 */
export function HeatTable({
  caption,
  corner,
  columns,
  rows,
  scale,
}: {
  caption: string;
  corner: string;
  columns: { key: string; label: string }[];
  rows: HeatRow[];
  /** Legend of the shade steps 1-4. */
  scale: [string, string, string, string];
}) {
  return (
    <div>
      <Legend
        className="mb-4"
        items={scale.map((label, index) => ({
          swatch: <span className={cn('size-3 rounded-[3px]', SHADES[(index + 1) as HeatLevel])} aria-hidden="true" />,
          label,
        }))}
      />
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[36rem] border-separate border-spacing-0.5 text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 bg-card px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                {corner}
              </th>
              {columns.map((column) => (
                <th key={column.key} scope="col" className="px-2 py-2 text-center text-xs font-medium text-muted-foreground">
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <th scope="row" className="sticky left-0 bg-card px-3 py-1 text-left font-medium whitespace-nowrap">
                  {row.href ? (
                    <Link href={row.href} className="underline decoration-border underline-offset-4 hover:decoration-primary">
                      {row.label}
                    </Link>
                  ) : (
                    row.label
                  )}
                </th>
                {row.cells.map((cell, index) => (
                  <td key={columns[index].key} title={cell.hint} className={cn('tabular h-10 rounded-[4px] p-0 text-center', SHADES[cell.level])}>
                    {cell.href && cell.value > 0 ? (
                      <Link
                        href={cell.href}
                        aria-label={cell.hint}
                        className="flex h-10 items-center justify-center underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                      >
                        {cell.display}
                      </Link>
                    ) : (
                      cell.display
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
