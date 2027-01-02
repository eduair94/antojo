import 'server-only';
import { CatalogError, place, type Location } from './catalog';
import { orderChannels, placeDirectOrder } from './contacts';
import { dishSellers, NATIONWIDE } from './data';
import { appHandover, googleHandover } from './delivery';
import type { Dish } from './dish';
import { isEveryday } from './dish-facts';
import { amount } from './format';
import { limitConcurrency } from './limit';
import { DEFAULT_ZONE, zoneBySlug, zoneLocation } from './location';
import { menuGluten } from './menu-gluten';
import { menuPhotos, ownPhotos } from './menu-photos';
import { loadBranch } from './place-reads';
import { cheapestPlaces, type DishPeek, type DishPrices, type PlacePeek } from './preview';

/** Photos a quick view goes through: enough to decide, few enough to load. */
const PHOTOS = 6;
const MENU_LINES = 4;

/** Reads at once across all visitors, so quick views never hold back the pages. */
const slots = limitConcurrency(4);

/** `whole`: every read behind it answered, so it can be kept; otherwise it is shown once and asked for again. */
export interface PreviewAnswer<T> {
  data: T;
  whole: boolean;
}

export const dishPeek = (dish: Dish): DishPeek => ({ summary: dish.summary, photos: dish.photos });

async function cheapest(dish: Dish, location: Location, scope: string, withCity: boolean): Promise<PreviewAnswer<DishPrices>> {
  const table = await slots(() => dishSellers(dish, location, { kitchens: false }));
  // Own menus alone would call "the cheapest" what is only the cheapest of them.
  if (!table) throw new Error('the app lines of the dish could not be read');
  return { data: { scope, lines: cheapestPlaces(table.rows, withCity) }, whole: !table.failed };
}

/**
 * The cheapest places of a dish where its page looks for them: the same
 * searches, so going on to the page finds them already stored. Null when the
 * zone is not one.
 */
export async function dishPrices(dish: Dish, zoneSlug?: string): Promise<PreviewAnswer<DishPrices> | null> {
  if (zoneSlug) {
    const zone = await zoneBySlug(zoneSlug);
    if (!zone) return null;
    return cheapest(dish, zoneLocation(zone), zone.kind === 'city' ? `en ${zone.name}` : `a 2 km de ${zone.name}`, false);
  }
  const local = isEveryday(dish) && !dish.drinkType;
  return cheapest(dish, local ? { city: DEFAULT_ZONE } : NATIONWIDE, local ? 'en Montevideo' : 'en Uruguay', !local);
}

/** Photos, some dishes and how to order from a place; null when the catalog does not know it. */
export async function placePeek(id: string): Promise<PreviewAnswer<PlacePeek> | null> {
  return slots(async () => {
    const detail = await place(id).catch((error) => {
      if (error instanceof CatalogError && (error.status === 404 || error.status === 400)) return null;
      throw error;
    });
    if (!detail) return null;
    const branch = await loadBranch(detail);
    // Its own menu first, as its page does; the app's for a place that publishes none.
    const own = detail.menu?.items ?? [];
    const lines = own.length > 0 ? own : (branch?.lines ?? []);
    const all = [...own, ...(branch?.lines ?? [])];
    const pictured = menuPhotos(all);
    const glutenOf = menuGluten(all);
    const plain = lines.map((line) => ({ name: line.name, price: line.price != null ? amount(line.price, 'currency' in line && line.currency === 'USD' ? 'USD' : 'UYU') : null }));
    const menu = [...pictured.map(({ title, detail: cost }) => ({ name: title, price: cost ?? null })), ...plain];
    const names = new Set<string>();
    const direct = placeDirectOrder(detail);
    const data: PlacePeek = {
      photos: [...new Set([...ownPhotos(detail.media), ...pictured].map(({ src }) => src))].slice(0, PHOTOS),
      menu: menu
        .filter(({ name }) => !names.has(name) && names.add(name))
        .slice(0, MENU_LINES)
        .map((line) => ({ ...line, gluten: glutenOf(line.name) })),
      order: orderChannels(direct, branch?.detail?.url),
      noPhone: !detail.phone,
      delivers: (branch?.detail ? appHandover(branch.detail.deliveryMethods)?.delivery : googleHandover(detail.services ?? [])?.delivery) ?? null,
    };
    return { data, whole: detail.vendorIds.length === 0 || Boolean(branch?.detail && branch.menuRead) };
  });
}
