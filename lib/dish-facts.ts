import 'server-only';
import type { Location } from './catalog';
import { NATIONWIDE, dishOffers, dishRows } from './data';
import type { Dish } from './dish';
import { dishNumbers, indexNumbers, type DishNumbers } from './dish-places';

/**
 * Curated dishes are everyday food: Montevideo is the useful default. Rare
 * dishes are sold in a handful of places, so the whole country is shown.
 */
export const isEveryday = (dish: Pick<Dish, 'curated' | 'rarity'>): boolean => dish.curated && dish.rarity < 2;

/**
 * A dish's numbers in the whole country, for its title, description and share
 * card. An everyday dish's page reads Montevideo only: its country numbers stay
 * the app's own.
 */
export async function countryNumbers(dish: Dish): Promise<DishNumbers> {
  const [offers, rows] = await Promise.all([dishOffers(dish, NATIONWIDE), isEveryday(dish) ? [] : dishRows(dish, NATIONWIDE)]);
  return dishNumbers(offers.ok ? offers.value.summary : null, rows, indexNumbers(dish, offers.ok ? offers.value : null));
}

/** The same in one place. */
export async function localNumbers(dish: Dish, location: Location): Promise<DishNumbers> {
  const [offers, rows] = await Promise.all([dishOffers(dish, location), dishRows(dish, location)]);
  return dishNumbers(offers.ok ? offers.value.summary : null, rows);
}
