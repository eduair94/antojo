/**
 * A dish on both sides, the delivery app's menus and the places' own: which
 * own-menu lines add something the app does not show, and the numbers over
 * the two. Pure, tested in tests/dish-places.test.ts; lib/data.ts reads.
 */
import type { PlaceProductHit, PriceSummary } from './catalog';
import type { Dish } from './dish';
import { count } from './format';
import { median } from './insights';
import type { OfferRow } from './offer-table';
import { lowestPrice } from './own-price';
import { kindInfo } from './places';

/** Whether only liquor stores sell a dish: `sellers` are its app branches, `lines` its own-menu lines. */
export const onlyShopsSell = (sellers: ReadonlySet<string>, lines: readonly PlaceProductHit[]): boolean =>
  sellers.size === 0 && lines.every(({ place }) => place && kindInfo(place.kind).shop);

/**
 * The own-menu lines a dish's table adds: those of places off the app, and
 * those of places on it whose app menu does not show the dish (a place that
 * does is already a row, with both prices). `sellers` are the app branches
 * with a row; when that list was cut (`complete` false) a place on the app
 * may just be past the cut, so only places off the app are added.
 *
 * A liquor store sells the bottle, not the glass others serve: one price next
 * to the other says nothing, and would bend the typical price. Its lines are
 * the answer only for what nobody else sells (rakija).
 */
export function linesOffApp(lines: readonly PlaceProductHit[], sellers: ReadonlySet<string>, complete: boolean): PlaceProductHit[] {
  const added = lines.filter(({ place }) => place && (place.vendorIds.length === 0 || (complete && !place.vendorIds.some((branch) => sellers.has(branch)))));
  return onlyShopsSell(sellers, added) ? added : added.filter(({ place }) => !kindInfo(place!.kind).shop);
}

/** A read of a dish's lines in an area, as far as its reach matters. */
interface AreaRead {
  complete: boolean;
  summary: Pick<PriceSummary, 'vendors'>;
}

/**
 * The index's numbers when the country's lines may show fewer places than
 * there are: the read was cut, or it is a base dish, whose few searches may
 * miss a variant. For `known` of dishNumbers; the page's header, its
 * description and its share card all ask here, so they say the same.
 */
export function indexNumbers<T extends Pick<Dish, 'variants'>>(dish: T, read: AreaRead | null): T | undefined {
  return read && (!read.complete || dish.variants > 0) ? dish : undefined;
}

/** Under this share of the places the index knows on the app, a read says little about each city. */
const MOST_PLACES = 0.8;

/** Whether the lines read leave out so many places that a count per city would mislead. */
export function missesPlaces(dish: Pick<Dish, 'appVendors' | 'variants'>, read: AreaRead): boolean {
  return !read.complete || (dish.variants > 0 && read.summary.vendors < dish.appVendors * MOST_PLACES);
}

export interface DishNumbers {
  /** Places that sell it: the app's, plus the ones only an own menu adds. */
  places: number;
  /** The lowest price shown, the app's or a place's own. */
  from: number | null;
  /** Median of the lowest price of each place; of the app's prices when the rows do not hold every app place. Null when only the cheap end was read. */
  median: number | null;
  /** The read ran out of pages, or failed: there are at least this many places, maybe more. */
  atLeast?: true;
}

/**
 * The numbers over a dish's list: the app's read (null when it failed) and the
 * table's rows. `known` are the index's numbers for the same area (see
 * indexNumbers), and win when they count more places: the summary would then
 * say fewer than there are, and than the dish's own card. A read cut at its
 * cheap end with nothing better known counts "at least" its places and has no
 * median: pizza in Montevideo said 290 places and $175 with 563 places and
 * $275 in the catalog (2026-12-26). The same for a read that failed: the rows
 * left are own menus, or another read nobody vouches for.
 */
export function dishNumbers(read: { complete: boolean; summary: PriceSummary } | null, rows: readonly OfferRow[], known?: { vendors: number; median: number | null }): DishNumbers {
  const summary = read?.summary ?? null;
  const lowest = new Map<string, number>();
  for (const row of rows) lowest.set(row.vendorId, Math.min(lowest.get(row.vendorId) ?? Infinity, lowestPrice(row)));
  const own = new Set(rows.filter((row) => row.source === 'carta').map((row) => row.vendorId)).size;
  const onApp = lowest.size - own;
  const prices = [...lowest.values()];
  const listed = Math.max(summary?.vendors ?? 0, onApp);
  if (known && known.vendors > listed + own) {
    return { places: known.vendors, from: prices.length ? Math.min(...prices) : (summary?.min ?? null), median: known.median };
  }
  const from = summary?.min == null && prices.length === 0 ? null : Math.min(summary?.min ?? Infinity, ...prices);
  if (!read?.complete && listed + own > 0) return { places: listed + own, from, median: known?.median ?? null, atLeast: true };
  return {
    places: listed + own,
    from,
    median: own > 0 && onApp >= listed ? median(prices) : (summary?.median ?? median(prices)),
  };
}

/** Below this many places, the page of a dish in a city or barrio is too thin to be indexed. */
export const MIN_INDEXED_PLACES = 3;

/** Why a dish's table can hold fewer places than its total. */
export interface GapCause {
  /** The read ran out of pages, cheapest first. false: it did not, or nobody knows (a curated dish counts with the catalog's statistics). */
  cut: boolean;
  /** The total is the index's and counts the places of the dish's variants too (6 of the 91 of "Pan dulce"). */
  variants: boolean;
  /** The search the page links to looks for the same words as the list: it has the rest. "Pan dulce" links to "panettone", which does not. */
  sameSearch: boolean;
}

/** Says what a dish's table leaves out, and only what is true of the ones left out. Null when it holds (nearly) every place. */
export function listGap({ places, atLeast }: DishNumbers, rows: readonly Pick<OfferRow, 'vendorId'>[], { cut, variants, sameSearch }: GapCause): string | null {
  const listed = new Set(rows.map((row) => row.vendorId)).size;
  if (listed === 0 || (!atLeast && listed >= places * MOST_PLACES)) return null;
  const some = `La lista trae ${count(listed)}${atLeast ? '' : ` de los ${count(places)}`} lugares${cut ? ', empezando por los más baratos' : ''}`;
  if (sameSearch && (cut || !variants)) return `${some}: ${atLeast ? 'puede haber' : 'hay'} más en el buscador.`;
  return variants && !atLeast ? `${some}: el total cuenta también los que venden una variante.` : `${some}.`;
}
