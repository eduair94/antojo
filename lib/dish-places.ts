/**
 * A dish on both sides, the delivery app's menus and the places' own: which
 * own-menu lines add something the app does not show, and the numbers over
 * the two. Pure, tested in tests/dish-places.test.ts; lib/data.ts reads.
 */
import type { PlaceProductHit, PriceSummary } from './catalog';
import { median } from './insights';
import type { OfferRow } from './offer-table';
import { lowestPrice } from './own-price';

/**
 * The own-menu lines a dish's table adds: those of places off the app, and
 * those of places on it whose app menu does not show the dish (a place that
 * does is already a row, with both prices). `sellers` are the app branches
 * with a row; when that list was cut (`complete` false) a place on the app
 * may just be past the cut, so only places off the app are added.
 */
export function linesOffApp(lines: readonly PlaceProductHit[], sellers: ReadonlySet<string>, complete: boolean): PlaceProductHit[] {
  return lines.filter(({ place }) => place && (place.vendorIds.length === 0 || (complete && !place.vendorIds.some((branch) => sellers.has(branch)))));
}

export interface DishNumbers {
  /** Places that sell it: the app's, plus the ones only an own menu adds. */
  places: number;
  /** The lowest price shown, the app's or a place's own. */
  from: number | null;
  /** Median of the lowest price of each place; of the app's prices when the rows do not hold every app place. */
  median: number | null;
}

/**
 * The numbers over a dish's list: the app's summary (null when that read
 * failed) and the table's rows. `known` are the index's numbers for the same
 * area, passed when the list was cut at its cheap end (a base dish such as
 * "Milanesa" has more lines than a page reads) and for every base dish, whose
 * few searches may miss a variant: the summary would then say fewer places
 * than there are, and than the dish's own card.
 */
export function dishNumbers(summary: PriceSummary | null, rows: readonly OfferRow[], known?: { vendors: number; median: number | null }): DishNumbers {
  const lowest = new Map<string, number>();
  for (const row of rows) lowest.set(row.vendorId, Math.min(lowest.get(row.vendorId) ?? Infinity, lowestPrice(row)));
  const own = new Set(rows.filter((row) => row.source === 'carta').map((row) => row.vendorId)).size;
  const onApp = lowest.size - own;
  const prices = [...lowest.values()];
  const listed = Math.max(summary?.vendors ?? 0, onApp);
  if (known && known.vendors > listed + own) {
    return { places: known.vendors, from: prices.length ? Math.min(...prices) : (summary?.min ?? null), median: known.median };
  }
  return {
    places: listed + own,
    from: summary?.min == null && prices.length === 0 ? null : Math.min(summary?.min ?? Infinity, ...prices),
    median: own > 0 && onApp >= listed ? median(prices) : (summary?.median ?? median(prices)),
  };
}
