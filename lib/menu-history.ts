/**
 * How a place's own menu changed between readings (the catalog's
 * `menu.changes`): which prices moved, by how much since the first reading,
 * which dishes came in and which are gone. Pure, tested in
 * tests/menu-history.test.ts.
 */
import type { PlaceMenuChange } from './catalog';
import { count, percent, shortDate } from './format';

export interface MenuHistory {
  /** Every price change, newest first. */
  prices: PlaceMenuChange[];
  /** Dishes that came in or left, newest first, each one once (its last move). */
  added: PlaceMenuChange[];
  removed: PlaceMenuChange[];
  /** First reading the changes are measured from. */
  since: string | null;
  /** Dishes dearer or cheaper today than in their first reading, and the average move of each group. */
  up: { dishes: number; averagePct: number };
  down: { dishes: number; averagePct: number };
}

const newestFirst = (a: PlaceMenuChange, b: PlaceMenuChange) => b.at.localeCompare(a.at);

function average(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

/** The first change of each product in the order given. */
function oncePerProduct(changes: PlaceMenuChange[]): PlaceMenuChange[] {
  const seen = new Set<string>();
  return changes.filter((change) => !seen.has(change.product.id) && seen.add(change.product.id));
}

/** Each dish's move from its first known price to its last one, in percent. Dishes that changed currency have none. */
function netMoves(prices: PlaceMenuChange[]): number[] {
  const byDish = new Map<string, PlaceMenuChange[]>();
  for (const change of prices) byDish.set(change.product.id, [...(byDish.get(change.product.id) ?? []), change]);
  return [...byDish.values()].flatMap((moves) => {
    const last = moves[0];
    const first = moves[moves.length - 1];
    if (last.price == null || !first.previousPrice || last.currency !== first.currency) return [];
    return [((last.price - first.previousPrice) / first.previousPrice) * 100];
  });
}

/** Null when the menu has not changed since it was first read. */
export function menuHistory(changes: PlaceMenuChange[] | null | undefined): MenuHistory | null {
  if (!changes?.length) return null;
  const all = [...changes].sort(newestFirst);
  const prices = all.filter((change) => change.kind === 'price');
  const moves = oncePerProduct(all.filter((change) => change.kind !== 'price'));
  const net = netMoves(prices);
  const ups = net.filter((pct) => pct > 0);
  const downs = net.filter((pct) => pct < 0);
  return {
    prices,
    added: moves.filter((change) => change.kind === 'added'),
    removed: moves.filter((change) => change.kind === 'removed'),
    since: all.reduce<string | null>((oldest, { previousObservedAt: at }) => (at && (!oldest || at < oldest) ? at : oldest), null),
    up: { dishes: ups.length, averagePct: average(ups) },
    down: { dishes: downs.length, averagePct: average(downs) },
  };
}

function plural(value: number, one: string, many: string): string {
  return `${count(value)} ${value === 1 ? one : many}`;
}

/** "Desde el 17 dic 2026: 21 precios subieron (+2,4 % en promedio), 1 producto nuevo y 2 que ya no están." */
export function menuHistoryLede(history: MenuHistory): string {
  const parts = [
    history.up.dishes ? `${plural(history.up.dishes, 'precio subió', 'precios subieron')} (${percent(history.up.averagePct)}${history.up.dishes > 1 ? ' en promedio' : ''})` : '',
    history.down.dishes
      ? `${plural(history.down.dishes, 'precio bajó', 'precios bajaron')} (${percent(history.down.averagePct)}${history.down.dishes > 1 ? ' en promedio' : ''})`
      : '',
    history.added.length ? plural(history.added.length, 'producto nuevo', 'productos nuevos') : '',
    history.removed.length ? plural(history.removed.length, 'que ya no está', 'que ya no están') : '',
  ].filter(Boolean);
  const start = history.since ? `Desde el ${shortDate(history.since)}` : 'Entre una lectura y otra';
  if (!parts.length) return `${start}, los precios que se movieron volvieron a su valor.`;
  const last = parts.pop();
  return `${start}: ${parts.length ? `${parts.join(', ')} y ${last}` : last}.`;
}
