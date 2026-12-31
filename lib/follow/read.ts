import 'server-only';
import {
  CatalogError,
  catalogAsPage,
  catalogNow,
  fullMenu,
  place as readPlace,
  searchPlaceProducts,
  searchProducts,
  type PlaceDetail,
  type Product,
  type ProductHit,
} from '../catalog';
import { NATIONWIDE, cartaIsDish, dishSellers, onlyPriced, searchSpellings, type Result } from '../data';
import { coeliacMenus, menusFor, type KitchenOf } from '../diet-lines';
import { getDish, getDrink, movedDishPath, type Dish } from '../dish';
import { dishPath } from '../dish-path';
import { placeFromParams, zoneBySlug, zoneLocation } from '../location';
import { menuFromPictures } from '../menu-research';
import type { OfferRow } from '../offer-table';
import { ownMenus } from '../own-menus';
import { placePath } from '../places';
import { loadVendor } from '../branch-reads';
import { activeFilters, hasDishFilters, UNITS, type SearchState } from '../search';
import { lineSearches, linesReadPerPlace, matchesPostFilters } from '../search-lines';
import { menuSpellings } from '../taxonomy';
import { statesDiets } from '../taxonomy/diets';
import { compareMenu, compareSellers, memoryOf, type MenuMemory, type MenuReading, type News, type SellerRow, type SellersMemory, type SellersReading } from './news';
import { parseSubject, type Subject } from './subject';

/**
 * What the catalog says about a followed thing: its name when somebody follows
 * it, and once a day the reading that is compared with the one before
 * (lib/follow/news.ts). The catalog failing throws: a failed reading is never
 * taken for an empty one.
 */

export interface NamedSubject {
  id: string;
  name: string;
  href: string;
}

export interface Reading {
  memory: unknown;
  news: News[];
  /** When the catalog read it, in ms. */
  at: number;
}

export interface FollowReader {
  /** The thing an id names, or null when there is no such thing. */
  resolve(id: string): Promise<NamedSubject | null>;
  /** Today's reading against the last one; null when the catalog no longer knows it. */
  read(id: string, memory: unknown, today: number): Promise<Reading | null>;
  /** False while something every reading needs is missing. */
  ready(): Promise<boolean>;
}

/** The dish or drink of a followed page, also after its page moved. */
function dishAt(path: string): Dish | undefined {
  const slug = path.split('/')[2];
  const known = path.startsWith('/bebida/') ? getDrink(slug) : getDish(slug);
  if (known) return known;
  const moved = movedDishPath(slug)?.split('/');
  return moved?.[1] === 'plato' ? getDish(moved[2]) : moved?.[1] === 'bebida' ? getDrink(moved[2]) : undefined;
}

/** A read, or null when the catalog says there is no such thing. */
async function known<T>(work: Promise<T>): Promise<T | null> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof CatalogError && (error.status === 404 || error.status === 400)) return null;
    throw error;
  }
}

/* ---------- Names ---------- */

async function resolvePlace(subject: Extract<Subject, { kind: 'lugar' }>): Promise<NamedSubject | null> {
  if (subject.source === 'app') {
    const branch = await loadVendor(subject.place);
    return branch ? { id: subject.id, name: branch.name ?? 'Local', href: `/local/${branch.id}` } : null;
  }
  const detail = await known(readPlace(subject.place));
  return detail ? { id: subject.id, name: detail.name, href: placePath(detail) } : null;
}

async function resolveDish(subject: Extract<Subject, { kind: 'plato' }>): Promise<NamedSubject | null> {
  const dish = dishAt(subject.path);
  if (!dish) return null;
  const path = dishPath(dish);
  if (!subject.zona) return { id: subject.id, name: dish.name, href: path };
  const zone = await zoneBySlug(subject.zona);
  // Drinks have no page per city.
  return zone ? { id: subject.id, name: `${dish.name} en ${zone.name}`, href: dish.drinkType ? path : `${path}/${subject.zona}` } : null;
}

async function resolveSearch({ id, query, state }: Extract<Subject, { kind: 'busqueda' }>): Promise<NamedSubject | null> {
  if (state.zona && !(await zoneBySlug(state.zona))) return null;
  const { label } = await placeFromParams({ zona: state.zona });
  const filters = activeFilters(state, undefined).map((filter) => filter.label.toLowerCase());
  return { id, name: [state.q ? `«${state.q}» en ${label}` : `Platos en ${label}`, ...filters].join(', '), href: `/buscar?${query}` };
}

/* ---------- Readings ---------- */

/** The price before a discount: a promotion is not a change. */
const listPrice = ({ price, originalPrice }: Pick<Product, 'price' | 'originalPrice'>) => (originalPrice != null && originalPrice > price! ? originalPrice : price!);

const newest = (dates: (string | null | undefined)[]) =>
  dates
    .filter((date): date is string => Boolean(date))
    .sort()
    .at(-1) ?? null;

async function appMenu(id: string): Promise<MenuReading | null> {
  const menu = await known(fullMenu(id));
  if (!menu) return null;
  const lines = menu.items.filter((item) => item.price != null && item.price > 0).map((item) => ({ id: item.id, name: item.name, price: listPrice(item) }));
  return { source: 'app', at: menu.observedAt ?? newest(menu.items.map((item) => item.observedAt)) ?? new Date(0).toISOString(), lines };
}

function ownMenu({ menu, lastSeenAt }: PlaceDetail): MenuReading | null {
  const items = (menu?.items ?? []).filter((item) => item.currency === 'UYU' && item.price > 0);
  if (!menu || items.length === 0) return null;
  return {
    source: 'propia',
    photo: menuFromPictures(menu),
    at: menu.checkedAt ?? newest(items.map((item) => item.seenAt)) ?? lastSeenAt,
    lines: items.map(({ id, name, price }) => ({ id, name, price })),
  };
}

async function readMenu(subject: Extract<Subject, { kind: 'lugar' }>): Promise<MenuReading | null> {
  if (subject.source === 'app') return appMenu(subject.place);
  const detail = await known(readPlace(subject.place));
  if (!detail) return null;
  const own = ownMenu(detail);
  if (own) return own;
  // Its page shows the app's menu when it publishes none; a place with neither may get one some day.
  const app = detail.vendorIds[0] ? await appMenu(detail.vendorIds[0]) : null;
  return app ?? { source: 'propia', at: detail.lastSeenAt, lines: [] };
}

const isGlutenFree = ({ diets }: OfferRow) => Boolean(diets?.includes('sin-tacc'));

/** A row of a dish's table at its lowest price, whoever publishes it. */
function dishRow(row: OfferRow, byUnit: boolean): SellerRow {
  const list = listPrice(row);
  const lowest = row.ownPrice != null ? Math.min(list, row.ownPrice) : list;
  return {
    place: row.vendorId,
    name: row.vendor ?? 'Local',
    product: row.product,
    value: byUnit ? Math.round(lowest / (row.units ?? 1)) : lowest,
    href: row.href,
    at: row.observedAt,
    ...(row.kitchen === 'warns' && isGlutenFree(row) ? { warns: true as const } : {}),
  };
}

/** The list of zones does not change from one day to the next: no need to ask for it with every reading. */
const zoneOf = (slug: string) => catalogAsPage(() => zoneBySlug(slug));

async function readDish(subject: Extract<Subject, { kind: 'plato' }>): Promise<SellersReading | null> {
  const dish = dishAt(subject.path);
  if (!dish) return null;
  const zone = subject.zona ? await zoneOf(subject.zona) : undefined;
  if (subject.zona && !zone) return null;
  const table = await dishSellers(dish, zone ? zoneLocation(zone) : NATIONWIDE);
  if (!table) throw new Error('the catalog did not answer for the dish');
  // As in readSearch: an alert goes out once, so it waits until somebody can tell who warns.
  if (table.rows.some((row) => isGlutenFree(row) && row.kitchen === 'unread')) throw new Error('the catalog did not say who warns people with coeliac disease');
  const rows = table.rows.map((row) => dishRow(row, dish.byUnit));
  return { rows, whole: table.whole, ...(dish.byUnit ? { piece: true } : {}), at: newest(rows.map((row) => row.at)) ?? new Date(0).toISOString() };
}

/** Lines read of a search: three catalog pages. */
const SEARCH_PAGE = 100;
const SEARCH_PAGES = 3;

const valueOf = <T>(result: Result<T>): T => {
  if (!result.ok) throw new Error('the catalog did not answer for the search');
  return result.value;
};

/** The app's lines of a search as /buscar lists them, and whether those are all. */
async function searchHits(
  state: SearchState,
  spellings: readonly string[],
  location: Awaited<ReturnType<typeof placeFromParams>>['location'],
  isShown: (hit: ProductHit) => boolean,
): Promise<{ hits: ProductHit[]; whole: boolean }> {
  const units = state.unidades ? UNITS[state.unidades] : undefined;
  const query = {
    ...location,
    q: state.q,
    match: 'name' as const,
    perVendor: 2,
    minPrice: state.min,
    maxPrice: state.max,
    minUnits: units?.min,
    maxUnits: units?.max,
    onSale: state.oferta || undefined,
    withImage: state.foto || undefined,
    sort: 'price_asc' as const,
  };
  const most = SEARCH_PAGE * SEARCH_PAGES;
  const { searches, match, cut, isAbout } = lineSearches(state, spellings);
  if (searches.length > 1) {
    const [q, ...others] = searches;
    const found = valueOf(
      await searchSpellings(
        { ...query, q, match, limit: most },
        others,
        state.dieta.length > 0 ? { keep: (hit) => matchesPostFilters(hit, state) && isAbout(hit.product) && isShown(hit), readPerVendor: linesReadPerPlace(state) } : undefined,
      ),
    );
    return { hits: found.items, whole: !cut && found.stats !== undefined && found.total <= most };
  }
  const hits: ProductHit[] = [];
  let total = 0;
  for (let page = 1; page <= SEARCH_PAGES; page++) {
    const found = await searchProducts({ ...query, page, limit: SEARCH_PAGE });
    hits.push(...found.items);
    total = found.total;
    if (found.items.length < SEARCH_PAGE) break;
  }
  return { hits, whole: total <= hits.length };
}

async function readSearch({ state }: Extract<Subject, { kind: 'busqueda' }>): Promise<SellersReading | null> {
  if (state.zona && !(await zoneOf(state.zona))) return null;
  const { location } = await catalogAsPage(() => placeFromParams({ zona: state.zona, radio: state.radio }));
  const spellings = state.q ? menuSpellings(state.q) : [];
  // An alert goes out once: without knowing who warns people with coeliac disease it waits for the next reading.
  if (state.dieta.includes('sin-tacc')) valueOf(await coeliacMenus());
  const { isShown, kitchenOf } = valueOf(await menusFor(state));
  const warning = (hit: Parameters<KitchenOf>[0]) => (kitchenOf(hit) === 'warns' ? { warns: true as const } : {});
  const { hits, whole } = await searchHits(state, spellings, location, isShown);
  const app = onlyPriced(hits, { drinks: true })
    .filter((hit) => matchesPostFilters(hit, state))
    // A price that is under the ceiling only while a promotion lasts is not a new result, unless discounts are what they look for.
    .filter(({ product }) => state.oferta || !state.max || listPrice(product) <= state.max)
    .map(({ product, vendor }): SellerRow => ({
      ...warning({ product, vendor }),
      place: vendor.id,
      name: vendor.name ?? 'Local',
      product: product.name,
      value: state.oferta ? product.price! : listPrice(product),
      href: `/local/${vendor.id}`,
      at: product.observedAt,
    }));
  // Own menus answer only words, diets and prices; the other filters describe delivery rows (app/buscar/page.tsx).
  const { searches, match, isAbout } = lineSearches(state, spellings);
  const appOnly = hasDishFilters({ ...state, dieta: [] }) || state.entrega || state.directo || state.oferta || state.foto || state.unidades;
  const own = appOnly
    ? []
    : await Promise.all(
        searches.map((words) => searchPlaceProducts({ ...location, q: words, match, minPrice: state.min, maxPrice: state.max, sort: 'price_asc', limit: SEARCH_PAGE })),
      );
  const carta = own
    .flatMap(({ items }) => items)
    .filter((hit) => cartaIsDish(undefined, hit) && statesDiets(hit.product, state.dieta) && isAbout(hit.product) && isShown(hit))
    .map(({ product, place }): SellerRow => ({
      ...warning({ product, place }),
      place: `carta:${place!.id}`,
      name: place!.name,
      product: product.name,
      value: product.price,
      href: `${placePath(place!)}#carta`,
      at: product.seenAt,
    }));
  const rows = [...app, ...carta];
  return { rows, whole: whole && own.every(({ items, total }) => total <= items.length), at: newest(rows.map((row) => row.at)) ?? new Date(0).toISOString() };
}

const inMs = <M>({ memory, news, at }: { memory: M; news: News[]; at: string }): Reading => ({ memory, news, at: Date.parse(at) || 0 });

export const catalogReader: FollowReader = {
  async resolve(id) {
    const subject = parseSubject(id);
    if (!subject) return null;
    return subject.kind === 'lugar' ? resolvePlace(subject) : subject.kind === 'plato' ? resolveDish(subject) : resolveSearch(subject);
  },
  async read(id, memory, today) {
    const subject = parseSubject(id);
    if (!subject) return null;
    // The starting point is what the page showed, stored answers included; from then on, what the catalog says today.
    const look = memory === null ? <T>(work: () => Promise<T>) => work() : catalogNow;
    if (subject.kind === 'lugar') {
      const menu = await look(() => readMenu(subject));
      return menu && inMs(compareMenu(memory as MenuMemory | null, menu, today));
    }
    const sellers = await look(() => (subject.kind === 'plato' ? readDish(subject) : readSearch(subject)));
    if (!sellers) return null;
    // What a list holds since its rule changed is no news, so those searches start over: descriptions by diet (2026-12-30), and lines with a warning among the gluten-free ones (2026-12-31).
    const dieta = subject.kind === 'busqueda' ? subject.state.dieta : [];
    const reads = dieta.length > 0 ? `${subject.id}#${dieta.includes('sin-tacc') ? 'trazas' : 'full'}` : subject.id;
    const outcome = compareSellers(memoryOf(memory as SellersMemory | null, id, reads), sellers, today);
    return inMs(reads === id ? outcome : { ...outcome, memory: { ...outcome.memory, of: reads } });
  },
  // Until the places' own menus are read, a dish looks dearer than it is, and the day after it would look like a drop.
  ready: async () => (await ownMenus()).size > 0,
};
