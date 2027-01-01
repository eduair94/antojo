import type { PlaceDish, PlaceDishHit } from './catalog';
import type { OfferRow } from './offer-table';
import { productKey } from './text';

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

/** Who sells the dish with a price, and whether each side was read whole: past a cut, or after a failure, nobody knows. */
export interface PricedPlaces {
  /** App branches and `carta:<place>`, as the rows of a dish's table name them. */
  ids: ReadonlySet<string>;
  appComplete: boolean;
  ownMenusComplete: boolean;
}

/** The places already listed with a price. */
export function pricedPlaces(rows: readonly Pick<OfferRow, 'vendorId'>[]): Set<string> {
  return new Set(rows.map((row) => row.vendorId));
}

/** Whether a price of the place may exist that this page did not read. */
function mayHavePrice({ vendorIds, menuItems }: UnpricedRow['place'], { appComplete, ownMenusComplete }: PricedPlaces): boolean {
  return (!appComplete && vendorIds.length > 0) || (!ownMenusComplete && (menuItems ?? 0) > 0);
}

/**
 * One row per place that has no price for the dish, in the order given. A
 * place whose price may just not have been read is left out: "sin precio
 * publicado" must be true.
 */
export function unpricedRows(hits: readonly PlaceDishHit[], priced: PricedPlaces): UnpricedRow[] {
  const seen = new Set<string>();
  return hits.flatMap(({ dish, place, branches }) => {
    if (!place || seen.has(place.id) || mayHavePrice(place, priced) || [`carta:${place.id}`, ...place.vendorIds].some((id) => priced.ids.has(id))) return [];
    seen.add(place.id);
    return [{ dish, place, branches }];
  });
}

interface MenuName {
  name: string;
  section?: string | null;
}

/**
 * The dishes a place names that none of its menus, its own or the app's,
 * prices: neither under that name nor as the same dish (`dishOf`: "Chivito
 * canadiense" priced, "Chivito canadiense al plato" named).
 */
export function withoutPrice(dishes: readonly PlaceDish[], priced: readonly MenuName[], dishOf: (line: MenuName) => { slug: string } | undefined): PlaceDish[] {
  const names = new Set(priced.map(({ name }) => productKey(name)));
  const slugs = new Set(priced.map((line) => dishOf(line)?.slug));
  return dishes.filter((dish) => {
    const slug = dishOf(dish)?.slug;
    return !names.has(productKey(dish.name)) && !(slug && slugs.has(slug));
  });
}

/** Where it was read: "su Instagram", "una foto de su carta", "su web". */
export function sourceName(dish: Pick<PlaceDish, 'readFrom' | 'sourceUrl'>): string {
  if (dish.readFrom === 'picture') return 'una foto de su carta';
  return new URL(dish.sourceUrl).hostname.replace(/^www\./, '') === 'instagram.com' ? 'su Instagram' : 'su web';
}
