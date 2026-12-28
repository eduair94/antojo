import 'server-only';
import { cities, overview, placeFacets, type PlaceFacets } from './catalog';
import { attempt } from './data';
import { allDishPages, allDrinkPages, countPagesBy, curatedDishes, type Dish } from './dish';
import { dishPath } from './dish-path';
import { cityName } from './format';
import type { DishLine, LlmsSnapshot } from './llms-text';
import { allZones, montevideoBarrios, zoneSlug } from './location';
import { kindInfo } from './places';
import { CATEGORIES, CUISINES, NON_DISH_CATEGORIES } from './taxonomy/schema';

/**
 * What /llms.txt and /llms-full.txt say, gathered once per regeneration (the
 * routes are static, regenerated at most every 30 min, never built per request). Cost, measured
 * 2026-12-21 against production: four aggregate catalog reads that the API
 * answers in 0.4-0.9 s each (stats, place facets, cities, zones; they run in
 * parallel and share Next's data cache with the other pages) plus the dish
 * index already in memory (17,104 entries, about 0.2 s to load). No call walks
 * the menus or the places.
 */

/** Dishes listed per type of food in llms-full.txt (most sold first). */
const TOP_PER_CATEGORY = 25;
const EXOTIC = 60;
const DRINKS = 40;

const bySales = (a: Dish, b: Dish) => b.vendors - a.vendors || a.name.localeCompare(b.name, 'es');

function line(dish: Dish): DishLine {
  return { name: dish.name, path: dishPath(dish), vendors: dish.vendors, median: dish.median, summary: dish.summary || undefined };
}

/** The dish-index part of the snapshot: no catalog call. */
export function dishIndex(): Pick<LlmsSnapshot, 'dishPages' | 'drinkPages' | 'categories' | 'cuisines' | 'curated' | 'exotic' | 'drinks'> {
  const dishes = allDishPages();
  const drinks = allDrinkPages();
  const categories = countPagesBy('category')
    .filter(([slug]) => !NON_DISH_CATEGORIES.has(slug))
    .map(([slug, total]) => ({
      slug,
      label: CATEGORIES[slug],
      dishes: total,
      top: dishes
        .filter((dish) => dish.category === slug)
        .sort(bySales)
        .slice(0, TOP_PER_CATEGORY)
        .map(line),
    }));
  return {
    dishPages: dishes.length,
    drinkPages: drinks.length,
    categories,
    cuisines: countPagesBy('cuisine').map(([slug, total]) => ({ slug, label: CUISINES[slug], dishes: total })),
    curated: curatedDishes().map(line),
    exotic: dishes
      .filter((dish) => dish.rarity >= 2)
      .sort(bySales)
      .slice(0, EXOTIC)
      .map(line),
    drinks: [...drinks].sort(bySales).slice(0, DRINKS).map(line),
  };
}

/** How many places of each kind: the ones to eat at, or the shops. */
function kindCounts(facets: PlaceFacets, shops: boolean): { label: string; places: number }[] {
  return facets.kinds.flatMap((row) => {
    const info = kindInfo(row.kind);
    return Boolean(info.shop) === shops ? [{ label: info.label, places: row.places }] : [];
  });
}

export async function llmsSnapshot(now = new Date()): Promise<LlmsSnapshot> {
  const [stats, facets, cityList, zones, barrios] = await Promise.all([
    attempt(() => overview()),
    attempt(() => placeFacets()),
    attempt(() => cities()),
    allZones(),
    montevideoBarrios(),
  ]);
  // Same rules as the sitemap, so every linked city has a page.
  const known = new Set(zones.filter((zone) => zone.kind === 'city').map((zone) => zone.city));
  const menuCities = cityList.ok
    ? cityList.value.items
        .filter((city) => city.vendorsWithMenu >= 5 && known.has(city.city))
        .sort((a, b) => b.products - a.products)
        .map((city) => ({ slug: city.city, name: cityName(city.city), withMenu: city.vendorsWithMenu, products: city.products }))
    : [];
  const placeCities = facets.ok
    ? facets.value.cities
        .filter((city) => city.places >= 10)
        .sort((a, b) => b.places - a.places)
        .map((city) => ({ slug: city.city, name: city.name, department: city.department, places: city.places }))
    : [];

  return {
    generatedAt: now.toISOString(),
    menus: stats.ok
      ? {
          products: stats.value.products,
          withMenu: stats.value.vendorsWithMenu,
          branches: stats.value.vendors,
          priceChanges: stats.value.priceChanges,
          lastReadAt: stats.value.lastMenuObservedAt,
        }
      : null,
    places: facets.ok
      ? {
          total: facets.value.total,
          onApp: facets.value.onPedidosYa,
          departments: new Set(facets.value.cities.map((city) => city.department).filter(Boolean)).size,
          kinds: kindCounts(facets.value, false),
          shops: kindCounts(facets.value, true),
        }
      : null,
    menuCities,
    placeCities,
    barrios: barrios.map((zone) => ({ slug: zoneSlug(zone), name: zone.name })),
    ...dishIndex(),
  };
}

const BUILDING = process.env.NEXT_PHASE === 'phase-production-build';

/**
 * The snapshot for a route, or an error when the catalog failed after the
 * build: a background regeneration that throws keeps serving the last good
 * text instead of caching one without counts for hours. The build itself
 * (CI has no catalog key) still renders, without the catalog's counts.
 */
export async function snapshotForRoute(): Promise<LlmsSnapshot> {
  const snapshot = await llmsSnapshot();
  if (!BUILDING && (!snapshot.menus || !snapshot.places)) throw new Error('[llms] catalog unavailable; keeping the previous text');
  return snapshot;
}

/** Plain-text answer of both routes; the CDN may keep it 6 hours (counts move slowly). */
export function textResponse(text: string): Response {
  return new Response(text, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600, s-maxage=21600' },
  });
}
