import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Name of a chart row: a link when it has a page, with a small detail line (sample size, range). */
export function RowLabel({ label, href, detail }: { label: string; href?: string; detail?: string }) {
  return (
    <div className="min-w-0">
      {href ? (
        <Link href={href} className="font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-primary">
          {label}
        </Link>
      ) : (
        <span className="font-medium text-foreground">{label}</span>
      )}
      {detail ? <p className="text-xs text-muted-foreground">{detail}</p> : null}
    </div>
  );
}

/** Swatch + name pairs that say what each mark of a chart means. */
export function Legend({ items, className }: { items: { swatch: ReactNode; label: string }[]; className?: string }) {
  return (
    <ul className={cn('flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground', className)}>
      {items.map((item) => (
        <li key={item.label} className="inline-flex items-center gap-2">
          {item.swatch}
          {item.label}
        </li>
      ))}
    </ul>
  );
}

/** The numbers of a chart as a plain table, folded under it (the accessible twin of the drawing). */
export function DataTable({ caption, headers, rows }: { caption: string; headers: string[]; rows: (string | number)[][] }) {
  return (
    <details className="mt-3 text-sm">
      <summary className="inline-flex h-10 cursor-pointer items-center text-muted-foreground underline underline-offset-4 hover:text-foreground">
        Ver los números en una tabla
      </summary>
      <div className="mt-2 overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-left">
          <caption className="sr-only">{caption}</caption>
          <thead className="bg-muted text-xs text-muted-foreground">
            <tr>
              {headers.map((header, index) => (
                <th key={header} scope="col" className={cn('px-3 py-2 font-medium', index > 0 && 'text-right')}>
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={String(row[0])} className="border-t border-border">
                {row.map((cell, index) =>
                  index === 0 ? (
                    <th key={index} scope="row" className="px-3 py-2 font-medium">
                      {cell}
                    </th>
                  ) : (
                    <td key={index} className="tabular px-3 py-2 text-right">
                      {cell}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/** A chart with its legend above and its note (source, sample, caveats) below. */
export function ChartFigure({ label, legend, note, children }: { label: string; legend?: ReactNode; note?: ReactNode; children: ReactNode }) {
  return (
    <figure aria-label={label} className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      {legend ? <div className="mb-4">{legend}</div> : null}
      {children}
      {note ? <figcaption className="mt-4 text-xs text-muted-foreground">{note}</figcaption> : null}
    </figure>
  );
}
