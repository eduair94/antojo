import { niceCeil, ticks, type Spread } from '@/lib/insights';
import { DataTable, Legend, RowLabel } from './chart-parts';

export interface RangeRow {
  key: string;
  label: string;
  href?: string;
  detail?: string;
  spread: Spread;
}

/**
 * Price spread per row on one shared axis: a thin line for 8 of every 10
 * prices (p10-p90), a band for the middle half (p25-p75) and a dot for the
 * median, printed at the end of the row.
 */
export function RangeChart({ rows, label, format }: { rows: RangeRow[]; label: string; format: (value: number) => string }) {
  const max = niceCeil(Math.max(...rows.map((row) => row.spread.p90)));
  const at = (value: number) => `${((value / max) * 100).toFixed(2)}%`;
  const axis = ticks(max);
  return (
    <div>
      <Legend
        className="mb-4"
        items={[
          { swatch: <span className="h-0.5 w-5 bg-chart-2/60" aria-hidden="true" />, label: '8 de cada 10 lugares' },
          { swatch: <span className="h-3 w-5 rounded-[4px] bg-chart-2/30" aria-hidden="true" />, label: 'La mitad del medio' },
          { swatch: <span className="size-3 rounded-full bg-chart-2" aria-hidden="true" />, label: 'Mediana' },
        ]}
      />
      <ul aria-label={label} className="space-y-4">
        {rows.map(({ key, label: name, href, detail, spread }) => (
          <li
            key={key}
            title={`${name}: la mitad de los lugares cobra entre ${format(spread.p25)} y ${format(spread.p75)}; 8 de cada 10, entre ${format(spread.p10)} y ${format(spread.p90)}.`}
            className="grid gap-x-4 gap-y-1 sm:grid-cols-[minmax(0,15rem)_1fr] sm:items-center"
          >
            <RowLabel label={name} href={href} detail={detail} />
            <div className="flex items-center gap-3">
              <div className="relative h-4 flex-1" aria-hidden="true">
                <span className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-chart-2/60" style={{ left: at(spread.p10), width: at(spread.p90 - spread.p10) }} />
                <span className="absolute inset-y-0.5 rounded-[4px] bg-chart-2/30" style={{ left: at(spread.p25), width: at(spread.p75 - spread.p25) }} />
                <span className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-chart-2 ring-2 ring-card" style={{ left: at(spread.median) }} />
              </div>
              <span className="tabular w-16 shrink-0 text-right text-sm font-semibold">{format(spread.median)}</span>
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-2 grid sm:grid-cols-[minmax(0,15rem)_1fr] sm:gap-x-4" aria-hidden="true">
        <span />
        <div className="flex items-center gap-3">
          <div className="relative h-5 flex-1 border-t border-border">
            {axis.map((value, index) => (
              <span
                key={value}
                className={`tabular absolute top-1 text-xs text-muted-foreground ${index === 0 ? '' : index === axis.length - 1 ? '-translate-x-full' : '-translate-x-1/2'}`}
                style={{ left: at(value) }}
              >
                {format(value)}
              </span>
            ))}
          </div>
          <span className="w-16 shrink-0" />
        </div>
      </div>
      <DataTable
        caption={label}
        headers={['Plato', 'Lugares', '10 %', '25 %', 'Mediana', '75 %', '90 %']}
        rows={rows.map(({ label: name, spread }) => [name, spread.n, format(spread.p10), format(spread.p25), format(spread.median), format(spread.p75), format(spread.p90)])}
      />
    </div>
  );
}
