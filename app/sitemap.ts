import type { MetadataRoute } from 'next';
import { CARD_PLACES_PATH } from '@/lib/card-places';
import { cities, placeFacets, searchPlaces, vendorsWithMenu, type Page } from '@/lib/catalog';
import { CHAINS, chainOf, chainPath, MIN_BRANCHES } from '@/lib/chains';
import { creatorsData } from '@/lib/creators';
import { cuisinePages } from '@/lib/cuisine-places';
import { attempt } from '@/lib/data';
import { DIET_PAGE_SLUGS, MIN_DIET_PLACES, dietPath } from '@/lib/diet-pages';
import { dietCities } from '@/lib/diet-places';
import { dietPlaceLists } from '@/lib/diet-reads';
import { allDishPages, allDrinkPages, countPagesBy, curatedDishes } from '@/lib/dish';
import { keepLastGood } from '@/lib/keep-last-good';
import { allZones, montevideoBarrios, zoneSlug } from '@/lib/location';
import { OPEN_PATH } from '@/lib/open-kinds';
import { hasPrices, kindPages, PLACE_LISTINGS, placePath } from '@/lib/places';
import { absolute } from '@/lib/site';
import { NON_DISH_CATEGORIES } from '@/lib/taxonomy/schema';
import { allTops, topPath, topsUpdated } from '@/lib/tops';
import { weeklyNotes } from '@/lib/weekly';
import { WEEKLY_PATH, weeklyPath } from '@/lib/weekly/schema';

export const revalidate = 86400;

/** Every item of a listing, 100 per catalog call; the catalog caps a listing at 200 pages. */
async function everyPage<T>(read: (page: number, limit: number) => Promise<Page<T>>): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; page <= 200; page++) {
    const batch = await read(page, 100);
    items.push(...batch.items);
    if (batch.items.length < 100) break;
  }
  return items;
}

/**
 * Hubs, the places of each diet by city, every dish page, every category and cuisine, every restaurant city
 * (and kind of place or cuisine in it), every open place to eat whose page has prices (`hasPrices`), every delivery-app branch
 * with a menu, and each curated dish in each city with menus. Dish-in-barrio
 * pages are reached through links; they index themselves only when they have
 * enough places (see /plato/[slug]/[zona]).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [cityList, zones, barrios, placeTotals, places, branches, diets] = await Promise.all([
    attempt(() => cities()),
    allZones(),
    montevideoBarrios(),
    attempt(() => placeFacets()),
    attempt(async () => (await Promise.all(PLACE_LISTINGS.map((listing) => everyPage((page) => searchPlaces({ ...listing, page }))))).flat()),
    attempt(() => everyPage((page, limit) => vendorsWithMenu({ page, limit }))),
    dietPlaceLists(),
  ]);
  // A failed read would drop thousands of pages from the sitemap for a day: keep the last complete one.
  // allZones answers an empty list when its read failed.
  keepLastGood(cityList, placeTotals, places, branches, diets, zones.length ? { ok: true, value: zones } : { ok: false, error: 'zones' });
  const placeCities = placeTotals.ok ? placeTotals.value.cities.filter((city) => city.places >= 10).map((city) => city.city) : [];
  const known = new Set(zones.filter((zone) => zone.kind === 'city').map((zone) => zone.city));
  const cityIds = cityList.ok ? cityList.value.items.filter((city) => city.vendorsWithMenu >= 5 && known.has(city.city)).map((city) => city.city) : [];

  const inChain = Map.groupBy(branches.ok ? branches.value.filter((branch) => branch.menuProducts > 0) : [], (branch) => chainOf(branch.name));
  const chains = CHAINS.filter((chain) => (inChain.get(chain)?.length ?? 0) >= MIN_BRANCHES);

  /** `lastModified` only where the data says when it changed: a made-up date teaches Google to ignore them all. */
  const entry = (path: string, priority: number, changeFrequency: 'daily' | 'weekly' = 'daily', lastModified?: string | null) => ({
    url: absolute(path),
    changeFrequency,
    priority,
    ...(lastModified ? { lastModified } : {}),
  });

  return [
    entry('/', 1),
    entry('/platos', 0.9),
    entry('/exoticos', 0.9),
    entry('/tops', 0.9, 'weekly', topsUpdated()),
    ...allTops().flatMap((top) => [
      entry(topPath(top), 0.9, 'weekly', topsUpdated()),
      ...(top.list.broad ? [entry(topPath(top, { view: 'fuentes' }), 0.8, 'weekly', topsUpdated())] : []),
    ]),
    entry('/videos', 0.8, 'weekly', creatorsData().updated),
    entry('/bebidas', 0.8),
    entry(CARD_PLACES_PATH, 0.9),
    ...DIET_PAGE_SLUGS.flatMap((diet) => [
      entry(dietPath(diet), 0.8),
      ...dietCities(diets.ok ? diets.value[diet] : [])
        .filter(({ places: total }) => total >= MIN_DIET_PLACES)
        .map(({ city }) => entry(dietPath(diet, city), 0.7, 'weekly')),
    ]),
    entry('/barrios', 0.8),
    entry('/subas', 0.7),
    entry('/analiticas', 0.7),
    entry('/negocios', 0.5, 'weekly'),
    entry('/desarrolladores', 0.4, 'weekly'),
    entry(WEEKLY_PATH, 0.8),
    ...weeklyNotes().map(({ date }) => entry(weeklyPath(date), 0.6, 'weekly', date)),
    entry('/acerca', 0.4, 'weekly'),
    entry('/contacto', 0.2, 'weekly'),
    entry('/terminos', 0.1, 'weekly'),
    entry('/privacidad', 0.1, 'weekly'),
    entry('/restaurantes', 0.8),
    ...(chains.length ? [entry('/cadenas', 0.7, 'weekly'), ...chains.map((chain) => entry(chainPath(chain), 0.7, 'weekly'))] : []),
    entry('/mapa', 0.8),
    entry(OPEN_PATH, 0.8),
    ...placeCities.map((city) => entry(`/restaurantes/${city}`, 0.7, 'weekly')),
    ...(places.ok ? kindPages(places.value).map((path) => entry(path, 0.7, 'weekly')) : []),
    ...(places.ok ? cuisinePages(places.value).map((path) => entry(path, 0.7, 'weekly')) : []),
    ...(places.ok ? places.value.filter(hasPrices).map((place) => entry(placePath(place), 0.5, 'weekly')) : []),
    // The branch page is noindex while its menu is empty (app/local/[id]).
    ...(branches.ok ? branches.value.filter((branch) => branch.menuProducts > 0).map((branch) => entry(`/local/${branch.id}`, 0.6, 'weekly', branch.menuObservedAt)) : []),
    ...countPagesBy('category')
      .filter(([slug]) => !NON_DISH_CATEGORIES.has(slug))
      .map(([slug]) => entry(`/categoria/${slug}`, 0.8, 'weekly')),
    ...countPagesBy('cuisine').map(([slug]) => entry(`/cocina/${slug}`, 0.7, 'weekly')),
    ...allDishPages().map((dish) => ({
      ...entry(`/plato/${dish.slug}`, dish.curated ? 0.9 : 0.6),
      // The painted dish at the top of its page; the photos of places live on other sites.
      ...(dish.illustration ? { images: [absolute(dish.illustration)] } : {}),
    })),
    ...allDrinkPages().map((drink) => entry(`/bebida/${drink.slug}`, 0.5)),
    ...cityIds.map((city) => entry(`/ciudad/${city}`, 0.7)),
    ...barrios.map((zone) => entry(`/barrio/${zoneSlug(zone)}`, 0.6)),
    ...curatedDishes().flatMap((dish) => cityIds.map((city) => entry(`/plato/${dish.slug}/${city}`, 0.6))),
  ];
}
