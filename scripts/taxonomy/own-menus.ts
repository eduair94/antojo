/**
 * Restaurants' own menus (their website or Instagram) as products of the
 * taxonomy, so a dish that is not on the delivery app gets its page too: the
 * place may not be there, or its menu there may leave the dish out. Pure,
 * tested in tests/own-menus.test.ts.
 */
import type { Place, PlaceDish, PlaceProduct } from '../../lib/catalog';
import { kindInfo } from '../../lib/places';
import { productKey } from '../../lib/text';
import type { DumpedProduct } from './common';

/** One line of the catalog's /v1/place-products/export: an item and every place that shares its menu. */
export interface OwnMenuItem {
  product: Pick<PlaceProduct, 'id' | 'name' | 'description' | 'section' | 'price' | 'currency' | 'image'>;
  places: Pick<Place, 'id' | 'kind' | 'city' | 'vendorIds' | 'closed'>[];
}

/** One line of the catalog's /v1/place-dishes/export: a dish nobody prices and every place that makes it. */
export interface UnpricedItem {
  dish: Pick<PlaceDish, 'id' | 'name' | 'description' | 'section'>;
  places: OwnMenuItem['places'];
}

type Known = readonly Pick<DumpedProduct, 'vendorId' | 'name'>[];
type Line = Pick<DumpedProduct, 'id' | 'name' | 'description' | 'section' | 'price' | 'image'>;

/** One product per open place that makes it: the ones its menu on the app (`listed`) lacks, or with `repeated` the ones it already has. */
function perPlace(line: Line, places: OwnMenuItem['places'], listed: ReadonlySet<string>, repeated = false): DumpedProduct[] {
  return places.flatMap((place) =>
    place.closed === 'permanent' || place.vendorIds.some((branch) => listed.has(lineOf(branch, line.name))) !== repeated
      ? []
      : [
          {
            ...line,
            vendorId: place.vendorIds[0] ?? `carta:${place.id}`,
            place: `carta:${place.id}`,
            city: place.city,
            ownMenu: true as const,
            ...(kindInfo(place.kind).shop ? { shop: true as const } : {}),
          },
        ],
  );
}

const lineOf = (vendorId: string, name: string) => `${vendorId}|${productKey(name)}`;
const linesOf = (known: Known) => new Set(known.map((product) => lineOf(product.vendorId, product.name)));

const ofItems = (items: readonly OwnMenuItem[], app: Known, repeated: boolean): DumpedProduct[] => {
  const listed = linesOf(app);
  return items.flatMap(({ product: { id, name, description, section, price, currency, image }, places }) =>
    perPlace({ id, name, description, section, price: currency === 'UYU' ? price : null, image: image ?? null }, places, listed, repeated),
  );
};

/**
 * One product per item and open place. A place that is also on the app keeps
 * its app branch as the seller, so it counts once, and adds only the items
 * its app menu does not list. Dollar prices are left out: medians are pesos.
 */
export const ownMenuProducts = (items: readonly OwnMenuItem[], app: Known): DumpedProduct[] => ofItems(items, app, false);

/**
 * The items the app menu lists too. They count in no number, but the site
 * shows them with the section and the price of the place's own menu, so that
 * section has to be judged (contexts.ts) and a report may be about them.
 */
export const repeatedProducts = (items: readonly OwnMenuItem[], app: Known): DumpedProduct[] => ofItems(items, app, true);

/** The same for the dishes known without a price, so one that nobody prices gets its page too. */
export function unpricedProducts(items: readonly UnpricedItem[], known: Known): DumpedProduct[] {
  const listed = linesOf(known);
  return items.flatMap(({ dish: { id, name, description, section }, places }) =>
    perPlace({ id, name, description, section, price: null, image: null }, places, listed).map((product) => ({ ...product, unpriced: true as const })),
  );
}
