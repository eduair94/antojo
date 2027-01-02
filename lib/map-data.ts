import 'server-only';
import { place as readPlace, searchPlaces, searchProducts, vendor as readVendor, type Place, type PlaceProductHit, type ProductHit, type ProductQuery } from './catalog';
import { acceptsDirectOrders, phoneSearch } from './contacts';
import { attempt, burgerOffers, cartaIsDish, cartaLines, menuLine, onlyPriced, type Result } from './data';
import { menusFor } from './diet-lines';
import { dishPath } from './dish-path';
import { getDish, getDrink, productIsDish, singular, withKinds, type Dish } from './dish';
import { linesOffApp } from './dish-places';
import { limitConcurrency } from './limit';
import { HOURS_BATCH, pinsFromHits, pinsFromPlaces, type MapPin, type MapState } from './map';
import { weeklyHours, type Interval } from './opening';
import { ownMenus } from './own-menus';
import { ownPriceOf } from './own-price';
import { kindInfo, placePath } from './places';
import { lineSearches } from './search-lines';
import { statesDiets } from './taxonomy/diets';

/**
 * Catalog reads behind /mapa. Measured 2026-12-20 on the live catalog:
 * "milanesa" within 3 km of Montevideo's centre is sold by 340 places, within
 * 10 km by 623; one page of 100 places takes 0.4-0.7 s. The map reads at most
 * MAX_PAGES pages (first pages, then the rest in parallel), ~0.7 s.
 */
const PAGE_SIZE = 100;
const MAX_PAGES = 4;
/**
 * A classifier dish is searched by words other dishes share, so a place's
 * cheapest line is often another dish ("Empanada de chivito"), and its several
 * searches used up MAX_PAGES: "chivito" showed 9 places within 3 km of
 * Montevideo's centre. Measured 2026-12-26 with its kinds (withKinds): 202,
 * and three lines per place find all but 2 of what five find. The widest
 * dish, "milanesa" within 10 km, fills the 12 pages in 1.7 s: 459 places.
 */
const DISH_LINES = 3;
const MAX_DISH_PAGES = 12;
/** With a diet and words the catalog also finds the words in descriptions: few lines in all, most of another dish. */
const DIET_LINES = 20;

export interface MapDish {
  slug: string;
  name: string;
  href: string;
}

export interface MapResult {
  pins: MapPin[];
  /** Places the catalog has for the search (app branches), before the page cap. */
  total: number;
  /** More places than the map read: zoom in or narrow the radius to see them all. */
  truncated: boolean;
  dish: MapDish | null;
}

function dishOf(state: MapState): Dish | undefined {
  const dish = state.plato ? (getDish(state.plato) ?? getDrink(state.plato)) : undefined;
  return dish && withKinds(dish);
}

/** A dish's searches without the plural of another one, which finds the same lines ("milanesa", "milanesas"). */
function searchesOf({ queries }: Dish): string[] {
  return queries.filter((query) => singular(query) === query || !queries.includes(singular(query)));
}

/** Every page of each search, up to `maxPages` in all: first pages together, then what is left together. */
async function readLines(queries: ProductQuery[], maxPages: number): Promise<{ items: ProductHit[]; total: number; truncated: boolean }> {
  const firsts = await Promise.all(queries.map((query) => searchProducts({ ...query, page: 1 })));
  const more: Promise<{ items: ProductHit[] }>[] = [];
  let budget = maxPages - firsts.length;
  let truncated = false;
  for (const [index, first] of firsts.entries()) {
    const pages = Math.ceil(first.total / PAGE_SIZE);
    for (let page = 2; page <= pages; page++) {
      if (budget <= 0) {
        truncated = true;
        break;
      }
      budget--;
      more.push(searchProducts({ ...queries[index], page }));
    }
  }
  const rest = await Promise.all(more);
  return {
    items: [...firsts, ...rest].flatMap((search) => search.items),
    total: Math.max(0, ...firsts.map((search) => search.total)),
    truncated,
  };
}

/**
 * Every place to eat around the point, nearest first, up to MAX_PAGES pages.
 * Measured 2026-12-21 on the live catalog: 10 km around Montevideo's centre
 * holds 4,033 places (5 km: 2,696; the map shows the nearest 400), 10 km
 * around Canelón Chico 19. One page of 100 takes 0.35-0.55 s.
 */
async function readPlaces(location: { lat: number; lng: number; radiusKm: number }): Promise<{ items: Place[]; total: number; truncated: boolean }> {
  const first = await searchPlaces({ ...location, sort: 'distance', limit: PAGE_SIZE, page: 1 });
  const pages = Math.min(MAX_PAGES, Math.ceil(first.total / PAGE_SIZE));
  const rest = await Promise.all(Array.from({ length: Math.max(0, pages - 1) }, (_, index) => searchPlaces({ ...location, sort: 'distance', limit: PAGE_SIZE, page: index + 2 })));
  return { items: [first, ...rest].flatMap((page) => page.items), total: first.total, truncated: first.total > pages * PAGE_SIZE };
}

/**
 * The pins for a map state: every place around the point that sells the dish
 * (a dish page's searches when `plato` names one, and every kind of it, see
 * withKinds; else the typed words), one pin each with its cheapest line, plus places whose own menu lists it.
 * With diets, the lines whose menu states all of them, of that dish or of any.
 * Without a dish, `lugares` shows every place around the point, with a menu
 * or without one; otherwise there is nothing to search: no pins.
 */
export async function mapPins(state: MapState): Promise<Result<MapResult>> {
  const dish = dishOf(state);
  const [first, ...others] = dish ? searchesOf(dish) : state.q ? [state.q] : [];
  const { searches: words, match, cut, isAbout } = lineSearches({ q: first, dieta: state.dieta, apto: state.apto }, others);
  // A place's cheapest line found by these words is often something else: several are read.
  const shared = Boolean(dish?.keys) || state.dieta.length > 0;
  const location = { lat: state.lat, lng: state.lng, radiusKm: state.radio };
  if (words.length === 0 && state.lugares) {
    return attempt(async () => {
      const places = await readPlaces(location);
      const pins = pinsFromPlaces(places.items, { placeHref: placePath, kindLabel: (place) => kindInfo(place.kind).one });
      return { pins, total: places.total, truncated: places.truncated, dish: null };
    });
  }
  if (words.length === 0) return { ok: true, value: { pins: [], total: 0, truncated: false, dish: null } };
  return attempt(async () => {
    // Apply discounts before the catalog picks the cheapest line per place.
    const filters = { ...location, onSale: state.oferta || undefined };
    const queries: ProductQuery[] = words.map((q) => ({
      q,
      match,
      exclude: dish?.exclude,
      ...filters,
      perVendor: !shared ? 1 : state.dieta.length > 0 && first ? DIET_LINES : DISH_LINES,
      sort: 'price_asc',
      limit: PAGE_SIZE,
    }));
    const [rule, lines, own, carta] = await Promise.all([
      menusFor(state),
      dish?.slug === 'hamburguesa' && !shared ? burgerOffers(dish, filters, MAX_PAGES) : readLines(queries, shared ? MAX_DISH_PAGES : MAX_PAGES),
      ownMenus(),
      // The first page of each search of own menus: far fewer lines than the app's (69 of milanesa in 3 km).
      state.oferta ? [] : Promise.all(words.map((q) => cartaLines({ q, match, exclude: dish?.exclude, ...location, sort: 'price_asc' }))).catch(() => []),
    ]);
    if (!rule.ok) throw new Error(rule.error);
    const { isShown, kitchenOf } = rule.value;
    /** With diets: the line states all of them, is what was searched and may be shown for them. */
    const fits = (hit: ProductHit | PlaceProductHit) => statesDiets(hit.product, state.dieta) && (dish !== undefined || isAbout(hit.product)) && isShown(hit);
    const isDrinkSearch = dish ? dish.drinkType !== null : Boolean(state.q);
    const hits = onlyPriced(lines.items, { drinks: isDrinkSearch }).filter((hit) => fits(hit) && (!dish || productIsDish(dish, menuLine(hit))));
    const sellers = new Set(hits.map((hit) => hit.vendor.id));
    const placeHits = linesOffApp(
      carta.flat().filter((hit) => fits(hit) && cartaIsDish(dish, hit)),
      sellers,
      !lines.truncated,
    );
    const pins = pinsFromHits(hits, placeHits, {
      direct: acceptsDirectOrders,
      noPhone: (vendor) => Boolean(phoneSearch(vendor)),
      placeHref: placePath,
      kitchenOf,
      ownPrice: ({ product, vendor }) => ownPriceOf(own.get(vendor.id)?.prices, product),
    });
    return {
      pins,
      total: lines.total,
      truncated: lines.truncated || cut,
      dish: dish ? { slug: dish.slug, name: dish.name, href: dishPath(dish) } : null,
    };
  });
}

const hoursSlots = limitConcurrency(8);

/**
 * Opening hours of map pins ('app:<id>' or 'carta:<id>'), as week spans, or
 * null when the place publishes none or the catalog cannot say. One branch
 * read each (~0.5 s, cached by the catalog client), a few at a time.
 */
export async function mapHours(ids: string[]): Promise<Record<string, Interval[] | null>> {
  const answers = await Promise.all(
    ids.slice(0, HOURS_BATCH).map((id) =>
      hoursSlots(async (): Promise<[string, Interval[] | null]> => {
        const [source, key] = id.split(':');
        try {
          if (source === 'app') {
            const branch = await readVendor(key);
            return [id, weeklyHours(branch.openingHours, branch.googlePlace?.openingHours)?.intervals ?? null];
          }
          if (source === 'carta') {
            const found = await readPlace(key);
            return [id, weeklyHours(null, found.openingHours)?.intervals ?? null];
          }
        } catch {
          // Unknown hours, not an error page.
        }
        return [id, null];
      }),
    ),
  );
  return Object.fromEntries(answers);
}
