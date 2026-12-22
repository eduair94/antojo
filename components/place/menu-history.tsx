import type { ReactNode } from 'react';
import { ChangeList } from '@/components/dish/change-list';
import type { PlaceMenuChange } from '@/lib/catalog';
import { amount, shortDate } from '@/lib/format';
import type { MenuHistory } from '@/lib/menu-history';

/** Rows shown before "ver más". */
const ROWS = 8;

/** The first rows of a list, and the rest behind a disclosure that works without JavaScript. */
function Folded<T>({ items, more, render }: { items: T[]; more: (hidden: number) => string; render: (items: T[], part: 'first' | 'rest') => ReactNode }) {
  const rest = items.slice(ROWS);
  return (
    <>
      {render(items.slice(0, ROWS), 'first')}
      {rest.length > 0 ? (
        <details className="mt-2">
          <summary className="flex min-h-10 cursor-pointer items-center text-sm font-medium text-primary underline underline-offset-4">{more(rest.length)}</summary>
          {render(rest, 'rest')}
        </details>
      ) : null}
    </>
  );
}

/** Dishes that came in or left: name, price and the reading that showed it. */
function Moves({ title, items, date }: { title: string; items: PlaceMenuChange[]; date: string }) {
  if (!items.length) return null;
  return (
    <div className="min-w-0">
      <h3 className="mb-2 text-lg font-semibold">{title}</h3>
      <Folded
        items={items}
        more={(hidden) => `Ver ${hidden} más`}
        render={(rows, part) => (
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card" aria-label={part === 'first' ? title : `${title}: los demás`}>
            {rows.map((change) => (
              <li key={`${change.product.id}-${change.at}`} className="flex items-start justify-between gap-4 px-4 py-3">
                <div className="min-w-0">
                  <p className="font-medium break-words">{change.product.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {date} {shortDate(change.at)}
                  </p>
                </div>
                <span className="tabular shrink-0 font-semibold">{amount(change.price ?? change.previousPrice, change.currency)}</span>
              </li>
            ))}
          </ul>
        )}
      />
    </div>
  );
}

/** What changed on a place's own menu: prices with both readings, new dishes and dishes no longer there. */
export function MenuHistoryList({ history }: { history: MenuHistory }) {
  return (
    <div className="space-y-6">
      {history.prices.length > 0 ? (
        <div>
          <Folded
            items={history.prices}
            more={(hidden) => (hidden === 1 ? 'Ver el otro cambio de precio' : `Ver los otros ${hidden} cambios de precio`)}
            render={(rows, part) => <ChangeList items={rows} label={part === 'first' ? 'Cambios de precio de la carta' : 'Más cambios de precio de la carta'} showVendor={false} />}
          />
        </div>
      ) : null}
      {history.added.length + history.removed.length > 0 ? (
        <div className="grid gap-6 md:grid-cols-2">
          <Moves title="Nuevos en la carta" items={history.added} date="Apareció el" />
          <Moves title="Ya no están en la carta" items={history.removed} date="Ya no estaba el" />
        </div>
      ) : null}
    </div>
  );
}
