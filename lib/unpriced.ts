import type { PlaceDish, PlaceDishHit } from './catalog';
import type { OfferRow } from './offer-table';

/**
 * Dishes known to exist whose price nobody published: a place names them on
 * its website, its Instagram or a menu without prices. They are shown apart
 * from every list, order and number that counts on a price. Pure, tested in
 * tests/unpriced.test.ts.
 */

/** One place that makes a dish, with the way it names it. */
export interface UnpricedRow {
  dish: PlaceDish;
  place: NonNullable<PlaceDishHit['place']>;
  branches: number;
}

/** The places already listed with a price, as the rows of a dish's table name them. */
export function pricedPlaces(rows: readonly Pick<OfferRow, 'vendorId'>[]): Set<string> {
  return new Set(rows.map((row) => row.vendorId));
}

/**
 * One row per place that no list shows with a price, in the order given.
 * `priced` holds app branches and `carta:<place>`; when that list was cut
 * (`complete` false) a place on the app may just be past the cut, so only
 * places off the app are said to have no price.
 */
export function unpricedRows(hits: readonly PlaceDishHit[], priced: ReadonlySet<string>, complete: boolean): UnpricedRow[] {
  const seen = new Set<string>();
  return hits.flatMap(({ dish, place, branches }) => {
    if (!place || seen.has(place.id) || priced.has(`carta:${place.id}`) || (complete ? place.vendorIds.some((branch) => priced.has(branch)) : place.vendorIds.length > 0))
      return [];
    seen.add(place.id);
    return [{ dish, place, branches }];
  });
}

/** Where it was read: "su Instagram", "una foto de su carta", "su web". */
export function sourceName(dish: Pick<PlaceDish, 'readFrom' | 'sourceUrl'>): string {
  if (dish.readFrom === 'picture') return 'una foto de su carta';
  return new URL(dish.sourceUrl).hostname.replace(/^www\./, '') === 'instagram.com' ? 'su Instagram' : 'su web';
}
