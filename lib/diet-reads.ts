import 'server-only';
import { searchPlaces, type Place } from './catalog';
import { coeliacMenus, everyPage, keptRead, linesAnywhere, PAGE } from './diet-lines';
import { dietPlaces, type DietPlace } from './diet-places';
import { montevideoBarrios, zoneSlug } from './location';
import { isDishProduct } from './taxonomy';
import { dietSearches } from './taxonomy/diets';
import { DIET_SLUGS, type DietSlug } from './taxonomy/schema';

/**
 * Every place of the country with something for each diet, read from the
 * catalog's menus: no harvest of its own and nothing kept in the repository.
 *
 * Measured 2026-12-30: 142 requests, 44 of them for the menus that warn
 * people with coeliac disease, for 273 places without gluten, 1,278 vegetarian
 * and 332 vegan (217, 1,207 and 291 before descriptions were searched). A
 * request under 6 hours old is answered from disk (lib/answer-store.ts), so a
 * visitor does not wait for them; all the diet pages share one read.
 */

/** What Google calls the places about each food ("Restaurante vegetariano", "Restaurante de comida sin gluten"). */
const GOOGLE_CATEGORY: Record<DietSlug, string> = { vegano: 'vegan', vegetariano: 'vegetarian', 'sin-tacc': 'gluten' };

type DietLists = Record<DietSlug, DietPlace[]>;

async function read(): Promise<DietLists> {
  const started = Date.now();
  const searches = [...new Set(DIET_SLUGS.flatMap((diet) => dietSearches([diet])))];
  const [{ lines, own }, warned, listed, dedicated, barrios] = await Promise.all([
    linesAnywhere(searches),
    coeliacMenus(),
    everyPage<Place>('places on the app', (page) => searchPlaces({ onApp: true, sort: 'name', page, limit: PAGE })),
    Promise.all(DIET_SLUGS.map((diet) => everyPage<Place>(GOOGLE_CATEGORY[diet], (page) => searchPlaces({ category: GOOGLE_CATEGORY[diet], sort: 'name', page, limit: PAGE })))),
    montevideoBarrios(),
  ]);
  // Nobody is offered as gluten free without the warnings of its menu.
  if (!warned.ok) throw new Error(warned.error);
  const lists = dietPlaces({
    lines,
    own,
    warned: warned.value,
    listed,
    dedicated: Object.fromEntries(DIET_SLUGS.map((diet, index) => [diet, dedicated[index]])) as Record<DietSlug, Place[]>,
    barrios: barrios.map((zone) => ({ slug: zoneSlug(zone), name: zone.name, lat: zone.lat, lng: zone.lng })),
    isFood: isDishProduct,
  });
  console.info(`[diet-places] ${DIET_SLUGS.map((diet) => `${lists[diet].length} ${diet}`).join(', ')}, read in ${Date.now() - started} ms`);
  return lists;
}

/** The three lists, read once per process for all the diet pages. */
export const dietPlaceLists = keptRead(read);
