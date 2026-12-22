/**
 * Restaurants' own menus (their website or Instagram) as products of the
 * taxonomy, so a dish that is not on the delivery app gets its page too: the
 * place may not be there, or its menu there may leave the dish out. Pure,
 * tested in tests/own-menus.test.ts.
 */
import type { Place, PlaceProduct } from '../../lib/catalog';
import { productKey } from '../../lib/text';
import type { DumpedProduct } from './common';

/** One line of the catalog's /v1/place-products/export: an item and every place that shares its menu. */
export interface OwnMenuItem {
  product: Pick<PlaceProduct, 'id' | 'name' | 'description' | 'section' | 'price' | 'currency' | 'image'>;
  places: Pick<Place, 'id' | 'city' | 'vendorIds' | 'closed'>[];
}

/**
 * One product per item and open place. A place that is also on the app keeps
 * its app branch as the seller, so it counts once, and adds only the items
 * its app menu does not list. Dollar prices are left out: medians are pesos.
 */
export function ownMenuProducts(items: readonly OwnMenuItem[], app: readonly Pick<DumpedProduct, 'vendorId' | 'name'>[]): DumpedProduct[] {
  const line = (vendorId: string, name: string) => `${vendorId}|${productKey(name)}`;
  const listed = new Set(app.map((product) => line(product.vendorId, product.name)));
  return items.flatMap(({ product, places }) =>
    places.flatMap((place) => {
      if (place.closed === 'permanent' || place.vendorIds.some((branch) => listed.has(line(branch, product.name)))) return [];
      return [
        {
          id: product.id,
          vendorId: place.vendorIds[0] ?? `carta:${place.id}`,
          city: place.city,
          name: product.name,
          description: product.description,
          section: product.section,
          price: product.currency === 'UYU' ? product.price : null,
          image: product.image ?? null,
          ownMenu: true as const,
        },
      ];
    }),
  );
}
