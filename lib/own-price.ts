/**
 * The same dish at two prices: what a place charges on the delivery app and
 * what its own menu (its website) says. Matching and the saving are pure and
 * tested in tests/own-price.test.ts; lib/own-menus.ts reads the menus.
 *
 * Measured on the live catalog, 2026-12-21: 59 places are on the app and
 * publish their own menu (2,567 own lines, 2,686 app lines). 637 app lines
 * have a line of the same name on the own menu: 477 cheaper there (median
 * 9 % less), 124 at the same price, 36 dearer. 17 of them are another product
 * under the same name (a slice on the app, the whole cake on the site; a
 * site priced in another currency): the price ratio limits drop those.
 */

/** Words that change nothing between two spellings of a line ("Milanesa c/ fritas", "Milanesa con fritas"). */
const FILLER = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'con', 'y', 'e', 'a', 'al', 'en', 'c', 'x']);

/**
 * What two spellings of one menu line share: lower case, no accents or
 * punctuation, no filler words, plurals folded, words in any order.
 * Numbers stay ("x6" is not "x12"; "600 ml" is not "1,5 l").
 */
export function lineKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((word) => word && !FILLER.has(word))
    .map((word) => (word.length > 3 ? word.replace(/(es|s)$/, '') : word))
    .sort()
    .join(' ');
}

/** An own-menu price counts as the same product only between half and one and a half times the app's. */
export const OWN_PRICE_RATIO = { min: 0.5, max: 1.5 } as const;

export interface OwnLine {
  name: string;
  price: number;
  currency: 'UYU' | 'USD';
}

/** Own-menu prices by line key; null marks a name the menu lists at several prices (sizes), which cannot be compared. */
export type OwnPrices = Map<string, number | null>;

/** The peso lines of an own menu, by key. Dollar menus (Punta del Este) are left out: no rate to compare with. */
export function ownPrices(lines: OwnLine[]): OwnPrices {
  const prices: OwnPrices = new Map();
  for (const line of lines) {
    if (line.currency !== 'UYU' || !(line.price > 0)) continue;
    const key = lineKey(line.name);
    if (!key) continue;
    const known = prices.get(key);
    prices.set(key, known === undefined || known === line.price ? line.price : null);
  }
  return prices;
}

/** The own-menu price of an app line, or null when the menu has no such line or the prices say it is another product. */
export function ownPriceOf(prices: OwnPrices | undefined, line: { name: string; price: number | null }): number | null {
  if (!prices || line.price == null || !(line.price > 0)) return null;
  const own = prices.get(lineKey(line.name));
  if (own == null) return null;
  const ratio = own / line.price;
  return ratio >= OWN_PRICE_RATIO.min && ratio <= OWN_PRICE_RATIO.max ? own : null;
}

interface TwoPrices {
  price: number;
  ownPrice?: number | null;
}

/** What the dish costs at its cheapest: the app's price or the place's own, whichever is lower. Price orders use this. */
export function lowestPrice(row: TwoPrices): number {
  return row.ownPrice != null && row.ownPrice < row.price ? row.ownPrice : row.price;
}

export interface Saving {
  /** Pesos less on the place's own menu. */
  amount: number;
  /** The same as a share of the app's price, whole percent (at least 1). */
  pct: number;
}

/** What ordering from the place saves against the app, or null when its own menu is not cheaper. */
export function saving(row: TwoPrices): Saving | null {
  if (row.ownPrice == null || row.ownPrice >= row.price) return null;
  const amount = row.price - row.ownPrice;
  return { amount, pct: Math.max(1, Math.round((amount / row.price) * 100)) };
}

/**
 * Rows a catalog price order ranked by their app price, ranked again by the
 * lowest price of each (ties keep the catalog's order). One page at a time:
 * a row can only move within the page the catalog put it on.
 */
export function rankByLowest<T>(rows: T[], prices: (row: T) => TwoPrices, direction: 'asc' | 'desc' = 'asc'): T[] {
  const sign = direction === 'asc' ? 1 : -1;
  return rows
    .map((row, index) => ({ row, index, value: lowestPrice(prices(row)) }))
    .sort((a, b) => sign * (a.value - b.value) || a.index - b.index)
    .map(({ row }) => row);
}

/** How the two prices compare, for the words next to them. */
export type PriceVerdict = 'own-cheaper' | 'same' | 'app-cheaper';

export function priceVerdict(row: TwoPrices): PriceVerdict | null {
  if (row.ownPrice == null) return null;
  return row.ownPrice < row.price ? 'own-cheaper' : row.ownPrice === row.price ? 'same' : 'app-cheaper';
}

/**
 * A whole menu against the place's own: how many lines are on both, how many
 * are cheaper there and the median saving of those, for the place's page.
 */
export function menuSavings(rows: TwoPrices[]): { compared: number; cheaper: number; medianPct: number | null } {
  const both = rows.filter((row) => row.ownPrice != null);
  const pcts = both
    .map((row) => saving(row)?.pct)
    .filter((pct): pct is number => pct != null)
    .sort((a, b) => a - b);
  const middle = Math.floor(pcts.length / 2);
  const medianPct = pcts.length === 0 ? null : pcts.length % 2 ? pcts[middle] : Math.round((pcts[middle - 1] + pcts[middle]) / 2);
  return { compared: both.length, cheaper: pcts.length, medianPct };
}
