import 'server-only';
import { cache } from 'react';
import { CatalogError, fullMenu, place, searchPlaces, unavailable, vendor, type PlaceDetail, type Product, type VendorDetail } from './catalog';
import { attempt } from './data';
import { cityName } from './format';
import { listedPlace } from './listed-places';
import { placeIdFromSlug } from './places';
import { normalize, searchWords } from './text';

/**
 * The place a /restaurante slug names, or null when the catalog does not know
 * it. When the catalog is down and nobody opened this place before, its row in
 * the stored listing stands in (`partial`). Other errors propagate to the
 * error page.
 */
export const loadPlace = cache(async (slug: string): Promise<PlaceDetail | null> => {
  const id = placeIdFromSlug(slug);
  if (!id) return null;
  try {
    return await place(id);
  } catch (error) {
    if (error instanceof CatalogError && (error.status === 404 || error.status === 400)) return null;
    const listed = unavailable(error) ? await listedPlace(id) : null;
    if (!listed) throw error;
    console.warn(`[catalog] place ${id} shown from the stored listing: ${error instanceof Error ? error.message : error}`);
    return listed;
  }
});

/** The place's branch on the delivery app (the first one) and its menu: logo, photos and reviews come from there. `menuRead`: its lines are the whole menu, not a failed read. */
export async function loadBranch(detail: PlaceDetail): Promise<{ detail: VendorDetail | null; lines: Product[]; menuRead: boolean } | null> {
  const id = detail.vendorIds[0];
  // The catalog just failed for the place itself: do not wait for it again. The page still links to the branch.
  if (!id || detail.partial) return null;
  const [branch, menu] = await Promise.all([attempt(() => vendor(id)), attempt(() => fullMenu(id))]);
  return { detail: branch.ok ? branch.value : null, lines: menu.ok ? menu.value.items.filter((item) => item.price != null) : [], menuRead: menu.ok };
}

export function placeCity(detail: Pick<PlaceDetail, 'city' | 'cityName'>): string {
  return detail.cityName ?? cityName(detail.city);
}

/** True when the city has another place of the same name (18 McDonald's in Montevideo): its title then needs the street. False when the read fails. */
export async function hasNamesake(detail: PlaceDetail): Promise<boolean> {
  // The catalog refuses a name it holds no word of ("Q'"): not a failure, just nothing to look for.
  const words = searchWords(detail.name);
  if (!detail.city || detail.partial || !words) return false;
  const found = await attempt(() => searchPlaces({ q: words, city: detail.city!, limit: 20 }));
  return found.ok && found.value.items.some((other) => other.id !== detail.id && normalize(other.name) === normalize(detail.name));
}
