import 'server-only';
import { place as readPlace, vendor as readVendor, vendorMenu } from './catalog';
import { directOrder, orderChannels, placeDirectOrder } from './contacts';
import { appHandover, googleHandover } from './delivery';
import { favoriteQuery, type FavoriteQuery, type FavoriteUpdate } from './favorites';
import { limitConcurrency } from './limit';
import { ownMenus } from './own-menus';
import { lowestPrice, ownPriceOf } from './own-price';

/** Reads at once across all visitors: the list is on screen already, it must not hold back the pages. */
const slots = limitConcurrency(6);

function located({ lat, lng }: { lat: number | null; lng: number | null }, delivers: boolean | null): Pick<FavoriteUpdate, 'place'> {
  return lat != null && lng != null ? { place: { lat, lng, delivers } } : {};
}

async function branchUpdate({ place, line }: FavoriteQuery): Promise<FavoriteUpdate> {
  const [branch, menu, own] = await Promise.all([readVendor(place.id), line ? vendorMenu(place.id, { q: line.name, limit: 50 }) : null, line ? ownMenus() : null]);
  const order = orderChannels(directOrder(branch), branch.url);
  const at = located(branch, appHandover(branch.deliveryMethods)?.delivery ?? null);
  const product = menu?.items.find((item) => item.id === line?.id);
  // Not in the answer is not proof that the place stopped selling it: the saved price stays, with its date.
  if (product?.price == null) return { order, ...at };
  return { order, ...at, price: lowestPrice({ price: product.price, ownPrice: ownPriceOf(own?.get(place.id)?.prices, product) }), seenAt: product.observedAt };
}

async function placeUpdate({ place, line }: FavoriteQuery): Promise<FavoriteUpdate> {
  const found = await readPlace(place.id);
  if (found.closed === 'permanent') return { closed: true, order: {} };
  const order = orderChannels(placeDirectOrder(found));
  const at = located(found, googleHandover(found.services ?? [])?.delivery ?? null);
  const product = line ? found.menu?.items.find((item) => item.id === line.id && item.currency === 'UYU') : undefined;
  return product ? { order, ...at, price: product.price, seenAt: product.seenAt } : { order, ...at };
}

/**
 * Today's contacts and price of a visitor's favorites, by favorite id. One
 * that the catalog cannot answer is left out: the page keeps what was saved.
 */
export async function favoriteUpdates(items: { id: unknown; name: unknown }[]): Promise<Record<string, FavoriteUpdate>> {
  const answers = await Promise.all(
    items.map(async ({ id, name }): Promise<[string, FavoriteUpdate] | null> => {
      const query = favoriteQuery(id, name);
      if (!query) return null;
      try {
        return [id as string, await slots(() => (query.place.source === 'app' ? branchUpdate(query) : placeUpdate(query)))];
      } catch (error) {
        console.error('[favoritos]', id, error instanceof Error ? error.message : error);
        return null;
      }
    }),
  );
  return Object.fromEntries(answers.filter((answer) => answer !== null));
}
