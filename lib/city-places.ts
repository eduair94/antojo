import 'server-only';
import { cache } from 'react';
import { CatalogError, placeFacets, type PlaceFacets } from './catalog';
import { kindBySlug, type KindInfo } from './places';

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
