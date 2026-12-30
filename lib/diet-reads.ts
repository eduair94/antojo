import 'server-only';
import { searchPlaceProducts, searchPlaces, searchProducts, type Page, type Place } from './catalog';
import { attempt, type Result } from './data';
import { dietPlaces, LINES_PER_PLACE, type DietPlace } from './diet-places';
import { montevideoBarrios, zoneSlug } from './location';
import { isDishProduct } from './taxonomy';
import { dietSearches } from './taxonomy/diets';
import { DIET_SLUGS, type DietSlug } from './taxonomy/schema';

/**
 * Every place of the country with something for each diet, read from the
 * catalog's menus: no harvest of its own and nothing kept in the repository.
 *
 * Measured 2026-12-30: 81 requests, 9.7 s with nothing stored, for 222 places
 * without gluten, 1,209 vegetarian and 297 vegan. A request under 6 hours old
 * is answered from disk (lib/answer-store.ts), so a visitor does not wait for
 * them; all the diet pages share one read.
 */

const PAGE = 100;
/** Pages of one search: past these the list is cut and the log says so. */
const MAX_PAGES = 40;
const FRESH_MS = 30 * 60 * 1000;

/** What Google calls the places about each food ("Restaurante vegetariano", "Restaurante de comida sin gluten"). */
const GOOGLE_CATEGORY: Record<DietSlug, string> = { vegano: 'vegan', vegetariano: 'vegetarian', 'sin-tacc': 'gluten' };

async function everyPage<T>(what: string, read: (page: number) => Promise<Page<T>>): Promise<T[]> {
  const first = await read(1);
  const pages = Math.ceil(first.total / PAGE);
  if (pages > MAX_PAGES) console.warn(`[diet-places] ${what} has ${pages} pages, ${MAX_PAGES} read`);
  const rest = await Promise.all(Array.from({ length: Math.min(pages, MAX_PAGES) - 1 }, (_, index) => read(index + 2)));
  return [first, ...rest].flatMap(({ items }) => items);
}

/** Each hit once: the searches of a diet find the same line. */
const once = <T>(hits: T[], key: (hit: T) => string): T[] => [...new Map(hits.map((hit) => [key(hit), hit])).values()];

type DietLists = Record<DietSlug, DietPlace[]>;

async function read(): Promise<DietLists> {
  const started = Date.now();
  const searches = [...new Set(DIET_SLUGS.flatMap((diet) => dietSearches([diet])))];
  const [lines, own, listed, dedicated, barrios] = await Promise.all([
    Promise.all(searches.map((q) => everyPage(q, (page) => searchProducts({ q, match: 'menu', perVendor: LINES_PER_PLACE, sort: 'price_asc', page, limit: PAGE })))),
    Promise.all(searches.map((q) => everyPage(q, (page) => searchPlaceProducts({ q, match: 'menu', sort: 'price_asc', page, limit: PAGE })))),
    everyPage<Place>('places on the app', (page) => searchPlaces({ onApp: true, sort: 'name', page, limit: PAGE })),
    Promise.all(DIET_SLUGS.map((diet) => everyPage<Place>(GOOGLE_CATEGORY[diet], (page) => searchPlaces({ category: GOOGLE_CATEGORY[diet], sort: 'name', page, limit: PAGE })))),
    montevideoBarrios(),
  ]);
  const lists = dietPlaces({
    lines: once(lines.flat(), ({ product, vendor }) => `${vendor.id}|${product.id}`),
    own: once(own.flat(), ({ product, place }) => `${place?.id}|${product.id}`),
    listed,
    dedicated: Object.fromEntries(DIET_SLUGS.map((diet, index) => [diet, dedicated[index]])) as Record<DietSlug, Place[]>,
    barrios: barrios.map((zone) => ({ slug: zoneSlug(zone), name: zone.name, lat: zone.lat, lng: zone.lng })),
    isFood: isDishProduct,
  });
  console.info(`[diet-places] ${DIET_SLUGS.map((diet) => `${lists[diet].length} ${diet}`).join(', ')}, read in ${Date.now() - started} ms`);
  return lists;
}

let kept: { lists: DietLists; at: number } | null = null;
let reading: Promise<DietLists> | null = null;

/** The three lists, read once per process for all the diet pages and kept for half an hour. A read that fails is not kept: the last good one stays. */
export async function dietPlaceLists(): Promise<Result<DietLists>> {
  if (kept && Date.now() - kept.at < FRESH_MS) return { ok: true, value: kept.lists };
  reading ??= read()
    .then((lists) => {
      kept = { lists, at: Date.now() };
      return lists;
    })
    .finally(() => (reading = null));
  const answer = await attempt(() => reading!);
  return !answer.ok && kept ? { ok: true, value: kept.lists } : answer;
}
