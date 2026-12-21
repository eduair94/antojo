import 'server-only';
import { place as readPlace, searchPlaceProducts, searchProducts, vendor as readVendor, type PlaceProductHit, type ProductHit, type ProductQuery } from './catalog';
import { acceptsDirectOrders, phoneSearch } from './contacts';
import { attempt, cartaIsDish, menuLine, onlyPriced, type Result } from './data';
import { dishPath } from './dish-path';
import { getDish, getDrink, productIsDish, type Dish } from './dish';
import { limitConcurrency } from './limit';
import { HOURS_BATCH, pinsFromHits, type MapPin, type MapState } from './map';
import { weeklyHours, type Interval } from './opening';
import { ownMenus } from './own-menus';
import { ownPriceOf } from './own-price';
import { placePath } from './places';

/**
 * Catalog reads behind /mapa. Measured 2026-12-20 on the live catalog:
 * "milanesa" within 3 km of Montevideo's centre is sold by 340 places, within
 * 10 km by 623; one page of 100 places takes 0.4-0.7 s. The map reads at most
 * MAX_PAGES pages (first pages, then the rest in parallel), ~0.7 s.
 */
const PAGE_SIZE = 100;
const MAX_PAGES = 4;
/** Own-site menus (dine-in) around the point: far fewer than app lines (69 milanesa lines in 3 km). */
const CARTA_LIMIT = 50;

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
  return state.plato ? (getDish(state.plato) ?? getDrink(state.plato)) : undefined;
}

/** Every page of each search, up to MAX_PAGES in all: first pages together, then what is left together. */
async function readLines(queries: ProductQuery[]): Promise<{ items: ProductHit[]; total: number; truncated: boolean }> {
  const firsts = await Promise.all(queries.map((query) => searchProducts({ ...query, page: 1 })));
  const more: Promise<{ items: ProductHit[] }>[] = [];
  let budget = MAX_PAGES - firsts.length;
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
 * The pins for a map state: every place around the point that sells the dish
 * (a dish page's searches when `plato` names one, else the typed words), one
 * pin each with its cheapest line, plus places whose own menu lists it.
 * Without a dish there is nothing to search: no pins.
 */
export async function mapPins(state: MapState): Promise<Result<MapResult>> {
  const dish = dishOf(state);
  const words = dish ? dish.queries : state.q ? [state.q] : [];
  if (words.length === 0) return { ok: true, value: { pins: [], total: 0, truncated: false, dish: null } };
  const location = { lat: state.lat, lng: state.lng, radiusKm: state.radio };
  return attempt(async () => {
    const queries: ProductQuery[] = words.map((q) => ({ q, match: 'name', exclude: dish?.exclude, ...location, perVendor: 1, sort: 'price_asc', limit: PAGE_SIZE }));
    const [lines, own, carta] = await Promise.all([
      readLines(queries),
      ownMenus(),
      searchPlaceProducts({ q: words[0], match: 'name', exclude: dish?.exclude, ...location, sort: 'price_asc', limit: CARTA_LIMIT }).catch(() => ({
        items: [] as PlaceProductHit[],
      })),
    ]);
    const isDrinkSearch = dish ? dish.drinkType !== null : true;
    const hits = onlyPriced(lines.items, { drinks: isDrinkSearch }).filter((hit) => !dish || productIsDish(dish, menuLine(hit)));
    const placeHits = carta.items.filter((hit) => cartaIsDish(dish, hit));
    const pins = pinsFromHits(hits, placeHits, {
      direct: acceptsDirectOrders,
      noPhone: (vendor) => Boolean(phoneSearch(vendor)),
      placeHref: placePath,
      ownPrice: ({ product, vendor }) => ownPriceOf(own.get(vendor.id)?.prices, product),
    });
    return {
      pins,
      total: lines.total,
      truncated: lines.truncated,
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
