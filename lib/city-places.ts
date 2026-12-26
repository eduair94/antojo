import 'server-only';
import { cache } from 'react';
import { CatalogError, placeFacets, searchPlaces, type Page, type Place, type PlaceFacets } from './catalog';
import { CUISINE_CATEGORY, cuisineCities } from './cuisine-places';
import { attempt } from './data';
import { kindBySlug, type KindInfo } from './places';
import type { CuisineSlug } from './taxonomy/schema';

export interface CityPlaces {
  facets: PlaceFacets;
  name: string;
  department: string | null;
}

/** A city's places to eat, counted by kind, or null when no place lists that city. Catalog outages propagate to the error page. */
export const cityPlaces = cache(async (slug: string): Promise<CityPlaces | null> => {
  if (!/^[a-z0-9-]{2,60}$/.test(slug)) return null;
  try {
    const facets = await placeFacets({ city: slug });
    const city = facets.cities.find((row) => row.city === slug);
    return facets.total > 0 && city ? { facets, name: city.name, department: city.department } : null;
  } catch (error) {
    if (error instanceof CatalogError && error.status === 400) return null;
    throw error;
  }
});

/** One kind of place in a city ("parrillas") and how many there are, or null when there is none. */
export async function cityKind(slug: string, kindSlug: string): Promise<{ slug: string; city: CityPlaces; kind: KindInfo; total: number } | null> {
  const kind = kindBySlug(kindSlug);
  const city = kind ? await cityPlaces(slug) : null;
  const total = city?.facets.kinds.find((row) => row.kind === kind?.kind)?.places ?? 0;
  return kind && city && total > 0 ? { slug, city, kind, total } : null;
}

/** Most places of a cuisine a city's page lists. */
export const CUISINE_LISTED = 50;

/** The restaurants of one cuisine in a city, best rated first, or null when there is none. Catalog outages propagate to the error page. */
export const cuisineInCity = cache(async (cuisine: CuisineSlug, slug: string): Promise<{ city: CityPlaces; places: Page<Place> } | null> => {
  const category = CUISINE_CATEGORY[cuisine];
  const city = category ? await cityPlaces(slug) : null;
  if (!city) return null;
  const places = await searchPlaces({ city: slug, category, sort: 'score', limit: CUISINE_LISTED });
  return places.items.length > 0 ? { city, places } : null;
});

/** The cities with a page for a cuisine, for its links. An extra: empty while the catalog fails. */
export async function citiesOfCuisine(cuisine: CuisineSlug): Promise<ReturnType<typeof cuisineCities>> {
  const category = CUISINE_CATEGORY[cuisine];
  if (!category) return [];
  const read = (page: number) => searchPlaces({ category, sort: 'name', limit: 100, page });
  const found = await attempt(async () => {
    const first = await read(1);
    const rest = Array.from({ length: Math.min(Math.ceil(first.total / 100), 5) - 1 }, (_, index) => read(index + 2));
    return [first, ...(await Promise.all(rest))].flatMap((page) => page.items);
  });
  return found.ok ? cuisineCities(cuisine, found.value) : [];
}
