/**
 * Restaurants of one cuisine in one city ("Comida china en Montevideo"). Pure,
 * tested in tests/cuisine-places.test.ts; lib/city-places.ts does the reading.
 */
import type { Place } from './catalog';
import { MIN_KIND_PLACES } from './places';
import type { CuisineSlug } from './taxonomy/schema';

/**
 * The word of Google's category that says the cuisine ("Restaurante chino").
 * Only cuisines with enough places in some city are here. Japanese food is left
 * out on purpose: "/restaurantes/<ciudad>/sushi" is already its page.
 */
export const CUISINE_CATEGORY: Partial<Record<CuisineSlug, string>> = {
  uruguaya: 'uruguayo',
  italiana: 'italiano',
  venezolana: 'venezolano',
  mexicana: 'mexicano',
  china: 'chino',
  armenia: 'armenio',
  peruana: 'peruano',
  espanola: 'española',
};

export const CUISINES_WITH_PLACES = Object.keys(CUISINE_CATEGORY) as CuisineSlug[];

export function cuisineCityPath(cuisine: CuisineSlug, city: string): string {
  return `/cocina/${cuisine}/${city}`;
}

/** The cities with enough places of a cuisine for a page of their own, most places first. */
export function cuisineCities(cuisine: CuisineSlug, places: readonly Pick<Place, 'city' | 'cityName' | 'category'>[]): { city: string; name: string; places: number }[] {
  const word = CUISINE_CATEGORY[cuisine];
  if (!word) return [];
  const cities = new Map<string, { city: string; name: string; places: number }>();
  for (const { city, cityName, category } of places) {
    if (!city || !category?.toLowerCase().split(/\s+/).includes(word)) continue;
    const row = cities.get(city) ?? { city, name: cityName ?? city, places: 0 };
    row.places++;
    cities.set(city, row);
  }
  return [...cities.values()].filter((row) => row.places >= MIN_KIND_PLACES).sort((a, b) => b.places - a.places || a.city.localeCompare(b.city));
}

/** The pages worth listing in the sitemap, counted from the places themselves. */
export function cuisinePages(places: readonly Pick<Place, 'city' | 'cityName' | 'category'>[]): string[] {
  return CUISINES_WITH_PLACES.flatMap((cuisine) => cuisineCities(cuisine, places).map(({ city }) => cuisineCityPath(cuisine, city)));
}
