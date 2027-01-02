import 'server-only';
import { cache } from 'react';
import {
  priceStats,
  searchPlaceDishes,
  searchPlaceProducts,
  searchPlaces,
  searchProducts,
  type Location,
  type Place,
  type PlaceDishHit,
  type PlaceProductHit,
  type PlaceProductQuery,
  type PriceChange,
  type PriceGroup,
  type PriceSummary,
  type ProductHit,
  type ProductQuery,
  type ProductSearch,
} from './catalog';
import { DELIVERY_RADIUS_KM } from './addresses';
import type { MenuOwner } from './coeliac-menus';
import { attempt, type Result } from './attempt';
import { DEEPER, deeperBatches } from './branch-search';
import type { DiscountFinder, Spot } from './card-discounts';
import { cardDiscounts } from './card-discounts-data';
import { acceptsDirectOrders, directOrder, orderChannels, phoneSearch, placeDirectOrder } from './contacts';
import { appHandover } from './delivery';
import { fitsDiets } from './diet-fit';
import { kitchensRead, type KitchenOf } from './diet-lines';
import { productIsDish, type Dish } from './dish';
import { dishNumbers, linesOffApp, MIN_INDEXED_PLACES, onlyShopsSell } from './dish-places';
import type { MenuLine } from './dish-rule';
import { DEFAULT_ZONE, allZones } from './location';
import { addLines, lineOrder as catalogOrder, mergeLines, ownMenuOrder } from './line-order';
import type { CardBand } from './search-prices';
import type { OfferRow } from './offer-table';
import { ownMenus, type OwnMenus } from './own-menus';
import { ownPriceOf } from './own-price';
import { offerLook, showsFood } from './photo-insight';
import { kindInfo, placePath } from './places';
import { renderAgainSoon } from './render-again';
import { hitsIn, placeHitsIn, type SubArea } from './sub-area';
import { dietsOfLine, isDishProduct, isDrinkProduct, isHeld, photoInsight } from './taxonomy';
import { warnsCoeliacs, type MenuWords } from './taxonomy/diets';
import { hitRef, placeRef } from './taxonomy/line-labels';
import { pricedPlaces, unpricedRows, type UnpricedRow } from './unpriced';
import { within } from './within';

/** Menus older than this are not shown as current prices. */
export const FRESH_DAYS = 30;

export { attempt, type Result };

/** Rows with a real price that are a dish (or, with `drinks`, a drink), not an add-on ("Agregá huevo frito", $45). */
export function onlyPriced(hits: ProductHit[], { drinks = false }: { drinks?: boolean } = {}): ProductHit[] {
  return hits.filter((hit) => {
    const { price } = hit.product;
    if (price == null || price <= 0) return false;
    const line = hitRef(hit);
    return !isHeld(line, price) && (isDishProduct(line) || (drinks && isDrinkProduct(line)));
  });
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

function summarize(hits: ProductHit[]): PriceSummary {
  const prices = hits.map((hit) => hit.product.price!).filter((price) => price > 0);
  return {
    products: hits.length,
    vendors: new Set(hits.map((hit) => hit.vendor.id)).size,
    min: prices.length ? Math.min(...prices) : null,
    max: prices.length ? Math.max(...prices) : null,
    avg: prices.length ? Math.round(prices.reduce((sum, price) => sum + price, 0) / prices.length) : null,
    median: median(prices),
  };
}

export interface DishOffers {
  /** Places selling the dish, one row each, ordered as asked. */
  hits: ProductHit[];
  summary: PriceSummary;
  /** false: the read ran out of pages, cheapest first, so `summary` counts only the cheap end. */
  complete: boolean;
}

/** How many rows a dish query reads: enough to rank every place of a city after filtering. */
const OFFER_POOL = 100;
/** Lines one place adds to a dish's table: its sizes and variants, not its whole menu. */
const LINES_PER_VENDOR = 5;
/** Catalog pages a dish's table reads over all its searches (600 lines). */
const MAX_LINE_PAGES = 6;
/** The same around a visitor's address, read at once: 3 km of central Montevideo hold 846 milanesa lines (2026-12-25). */
const MAX_NEAR_PAGES = 12;

type OfferSort = 'price_asc' | 'distance';

/** Cheapest first (by piece for dishes sold by the unit), or nearest first. */
function lineOrder(sort: OfferSort, byUnit: boolean): (a: ProductHit, b: ProductHit) => number {
  return catalogOrder(sort === 'distance' ? 'distance' : byUnit ? 'unit_price_asc' : 'price_asc');
}

/** The first line of each place, in the order given. */
function onePerVendor(lines: ProductHit[]): ProductHit[] {
  const vendors = new Set<string>();
  return lines.filter((hit) => !vendors.has(hit.vendor.id) && vendors.add(hit.vendor.id));
}

/** Every app line of a dish the page budget allows, and whether that was all of them. */
interface DishReading {
  lines: ProductHit[];
  complete: boolean;
}

/** A dish sold in at most this many places fits whole in the country's answer (8,225 of 8,421 pages, 2026-12-23). */
const RARE_PLACES = 80;

// Give a saved answer the same head start as the catalog's recent answers.
// Two readers used to wait in parallel. Retrying only after a slow failure
// made two 6.8 s errors take 13.6 s during a simulated outage.
const SHARE_WAIT_MS = 50;

/** A second reader can use the first answer, or make its own request if the first stalls or fails early. */
async function secondRead<T>(first: Promise<T>, read: () => Promise<T>): Promise<T> {
  try {
    const answer = await within(SHARE_WAIT_MS, first, null);
    if (answer !== null) return answer;
  } catch (error) {
    if (error instanceof Error && error.name === 'TimeoutError') throw error;
  }
  return read();
}

/** Share a catalog page across the metadata, menu and thinAreas of this render. Never keep a failed read. */
function shareDishRead<Q, T>(read: (query: Q) => Promise<T>) {
  const pages = cache(() => new Map<string, () => Promise<T>>());
  return (query: Q): Promise<T> => {
    const answers = pages();
    // These queries contain only the catalog's filters, sort and pagination.
    const key = JSON.stringify(query);
    const pending = answers.get(key);
    if (pending) return pending();

    const first = read(query);
    const result = Promise.withResolvers<T>();
    let joined = false;
    const fail = (error: unknown) => {
      answers.delete(key);
      result.reject(error);
    };
    const reuse = () => result.promise;
    first.then(
      (value) => {
        answers.set(key, reuse);
        result.resolve(value);
      },
      (error) => {
        if (!joined) fail(error);
      },
    );
    answers.set(key, () => {
      joined = true;
      answers.set(key, reuse);
      // Whichever reader arrived first, both need the same successful answer.
      Promise.any([first, secondRead(first, () => read(query))]).then(result.resolve, (failure: AggregateError) => fail(failure.errors[0]));
      return result.promise;
    });
    return result.promise;
  };
}

const dishProducts = shareDishRead((query: ProductQuery) => searchProducts(query));
const dishStats = shareDishRead((query: ProductQuery) => priceStats(query));
const ownProducts = shareDishRead((query: PlaceProductQuery) => searchPlaceProducts(query));

/**
 * The area to cut out of the country's answer instead of asking the catalog,
 * for a dish few places sell. There are 80 barrio and city pages per dish and
 * crawlers open them one by one: asking for each one was most of the errors
 * while the catalog was slow (Sentry ANTOJO-9). Null: ask the catalog.
 */
async function areaOfRareDish(dish: Dish, location: Location): Promise<SubArea | null> {
  if (dish.curated || dish.vendors > RARE_PLACES) return null;
  if (location.zone && location.radiusKm) {
    const center = (await allZones()).find((zone) => zone.id === location.zone);
    return center ? { center, radiusKm: location.radiusKm } : null;
  }
  return location.city && !location.radiusKm ? { city: location.city } : null;
}

/** Every line of a dish in a location, cut from the country's answer when that one is whole (see areaOfRareDish). */
const readDish = cache(async (dish: Dish, location: Location): Promise<Result<DishReading>> => {
  const area = await areaOfRareDish(dish, location);
  if (area) {
    const country = await askDish(dish, NATIONWIDE, true);
    // The catalog is not answering: asking it again for the area would only make the visitor wait twice.
    if (!country.ok) return country;
    if (country.value.complete) return { ok: true, value: { lines: hitsIn(area, country.value.lines), complete: true } };
  }
  return askDish(dish, location);
});

/**
 * Every line of a dish in a location: up to five per place (sizes and
 * variants), from each of the dish's searches, without repeats, cheapest
 * first. Each search reads its first page; the pages left go to the searches
 * that have more. This is what the dish page's table lists. With `wholeOnly`,
 * an answer the budget cannot hold is given up after the first pages.
 */
const askDish = cache(async (dish: Dish, location: Location, wholeOnly = false): Promise<Result<DishReading>> =>
  attempt(async () => {
    const near = location.lat != null;
    // Around a point the pages that do not fit are the furthest places, not the dearest.
    const sort = near ? 'distance' : dish.byUnit ? 'unit_price_asc' : 'price_asc';
    const read = (q: string, page: number) => dishProducts({ ...dishFilters(dish, location, q), perVendor: LINES_PER_VENDOR, sort, limit: OFFER_POOL, page });
    const firsts = await Promise.all(dish.queries.map((q) => read(q, 1)));
    const needed = firsts.reduce((pages, { total }) => pages + Math.max(1, Math.ceil(total / OFFER_POOL)), 0);
    if (wholeOnly && needed > MAX_LINE_PAGES) return { lines: [], complete: false };
    const items = firsts.flatMap((search) => search.items);
    // One or two pages short of the whole answer, reading them is worth more than an answer cut at its cheap end.
    const linePages = needed <= MAX_LINE_PAGES + 2 ? Math.max(needed, MAX_LINE_PAGES) : MAX_LINE_PAGES;
    let budget = (near ? MAX_NEAR_PAGES : linePages) - firsts.length;
    let complete = true;
    for (const [index, first] of firsts.entries()) {
      if (near) {
        const wanted = Math.max(0, Math.ceil(first.total / OFFER_POOL) - 1);
        const pages = Math.min(wanted, Math.max(0, budget));
        const rest = await Promise.all(Array.from({ length: pages }, (_, page) => read(dish.queries[index], page + 2)));
        items.push(...rest.flatMap((search) => search.items));
        budget -= pages;
        if (pages < wanted) complete = false;
        continue;
      }
      let last = first;
      for (let page = 2; budget > 0 && last.items.length === OFFER_POOL; page++, budget--) {
        last = await read(dish.queries[index], page);
        items.push(...last.items);
      }
      if (last.items.length === OFFER_POOL) complete = false;
    }
    const keys = new Set<string>();
    const lines = dishHits(dish, items).filter((hit) => {
      const key = `${hit.vendor.id}|${hit.product.id}`;
      return !keys.has(key) && keys.add(key);
    });
    return { lines: lines.sort(lineOrder('price_asc', dish.byUnit)), complete };
  }),
);

/** The app lines of a dish in a location (see readDish). */
export async function dishLines(dish: Dish, location: Location): Promise<Result<ProductHit[]>> {
  const reading = await readDish(dish, location);
  return reading.ok ? { ok: true, value: reading.value.lines } : reading;
}

/**
 * Burgers share their search with buns and extras. Reading five lines per
 * place cuts off most of the country. Read the cheapest at each place, then
 * look deeper only where that line was not a burger. One page per batch.
 * On 2026-12-31: 748 places nationwide, 428 in Montevideo. The map keeps
 * its smaller budget and reports the number of places before filtering.
 */
export async function burgerOffers(dish: Dish, location: Location, maxPages = MAX_NEAR_PAGES) {
  const filters = { ...dishFilters(dish, location, dish.query), sort: 'price_asc' as const, limit: OFFER_POOL };
  const read = (page: number) => dishProducts({ ...filters, perVendor: 1, page });
  const first = await read(1);
  const pages = Math.min(maxPages, Math.ceil(first.total / OFFER_POOL));
  const batch = Math.floor(OFFER_POOL / LINES_PER_VENDOR);
  const vendors = new Set<string>();
  let budget = MAX_LINE_PAGES;
  let truncated = false;
  const matching = async (items: ProductHit[]) => {
    const hits = dishHits(dish, items);
    const found = new Set(hits.map(({ vendor }) => vendor.id));
    const missing = new Map<string, number>();
    for (const { vendor } of items) {
      vendors.add(vendor.id);
      if (!found.has(vendor.id)) missing.set(vendor.id, 0);
    }
    const ids = [...missing.keys()];
    const more = [];
    for (let start = 0; start < ids.length && budget > 0; start += batch, budget--) {
      const vendorId = ids.slice(start, start + batch).join(',');
      more.push(dishProducts({ ...filters, vendorId, perVendor: LINES_PER_VENDOR }));
    }
    const extra = await Promise.all(more);
    const candidates = extra.flatMap((page) => page.items);
    for (const { vendor } of candidates) missing.set(vendor.id, (missing.get(vendor.id) ?? 0) + 1);
    const recovered = dishHits(dish, candidates);
    for (const { vendor } of recovered) missing.delete(vendor.id);
    // Neither a missing response nor five rejected lines prove there is no burger.
    if (extra.some((page) => page.items.length !== page.total) || [...missing.values()].some((n) => n === 0 || n >= LINES_PER_VENDOR)) truncated = true;
    return [...hits, ...recovered];
  };
  // Recheck the cheapest places while the other pages arrive.
  const rest = Promise.all(Array.from({ length: Math.max(0, pages - 1) }, (_, index) => read(index + 2)));
  const groups = await Promise.all([matching(first.items), rest.then((answers) => matching(answers.flatMap((page) => page.items)))]);
  const items = onePerVendor(groups.flat().sort(lineOrder('price_asc', false)));
  return { items, total: first.total, truncated: truncated || vendors.size !== first.total };
}

/**
 * Places that sell a dish in a location, one row each. Curated dishes keep
 * the catalog's own price statistics over their hand-written query;
 * classifier dishes, burgers and curated ones with a rule (whose query also
 * finds other food) use their own searches and count only
 * the rows that are that dish, so the numbers and the list agree.
 */
export const dishOffers = cache(async (dish: Dish, location: Location, sort: OfferSort = 'price_asc'): Promise<Result<DishOffers>> => {
  if (dish.slug === 'hamburguesa') {
    return attempt(async () => {
      const { items, truncated } = await burgerOffers(dish, location);
      const hits = sort === 'distance' ? items.sort(lineOrder(sort, false)) : items;
      return { hits, summary: summarize(hits), complete: !truncated };
    });
  }
  if (countsOwnRows(dish)) {
    const reading = await readDish(dish, location);
    if (!reading.ok) return reading;
    const hits = onePerVendor([...reading.value.lines].sort(lineOrder(sort, dish.byUnit)));
    return { ok: true, value: { hits, summary: summarize(hits), complete: reading.value.complete } };
  }
  return attempt(async () => {
    const filters = dishFilters(dish, location, dish.query);
    const order = sort === 'price_asc' && dish.byUnit ? 'unit_price_asc' : sort;
    const [search, stats] = await Promise.all([dishProducts({ ...filters, perVendor: 1, sort: order, limit: OFFER_POOL }), dishStats(filters)]);
    return { hits: dishHits(dish, search.items), summary: stats.overall, complete: true };
  });
});

/** What a read brought, or nothing when it failed. */
const answered = <T>(read: PromiseSettledResult<T>): T[] => (read.status === 'fulfilled' ? [read.value] : []);

/** Lines each dish adds to a search by type: one catalog page. */
export const KIND_POOL = 40;

/**
 * Menu lines of several dishes as one search: each dish's main search with
 * the same filters, only the rows that are that dish, merged in the order
 * asked, at most `perVendor` per place. What /buscar lists for a type of food
 * or drink with no words, where the catalog's own search has nothing to look
 * for. One failed search leaves the others; all failing is an error. `band`:
 * the dearer lines that the visitor's cards bring under the highest price asked for.
 * `branches`: only these, in the lists the catalog takes (lib/branch-search.ts).
 */
export async function kindLines(
  dishes: readonly Dish[],
  query: Omit<ProductQuery, 'q' | 'match' | 'exclude' | 'perVendor' | 'limit' | 'page'>,
  perVendor: number,
  band: CardBand | null = null,
  branches?: readonly string[],
): Promise<Result<SpellingSearch>> {
  const searches = dishes.flatMap((dish) => (branches ?? [undefined]).map((vendorId) => ({ dish, vendorId })));
  const limit = branches ? SPELLING_PAGE : KIND_POOL;
  const readAll = (prices: Partial<ProductQuery> = {}) =>
    Promise.allSettled(
      searches.map(async ({ dish, vendorId }) =>
        dishHits(dish, (await searchProducts({ ...query, ...prices, q: dish.query, match: 'name', exclude: dish.exclude, vendorId, perVendor, limit })).items),
      ),
    );
  const reading = readAll();
  const dearer = band ? await readAll({ ...band.prices, sort: 'price_asc' }) : [];
  const reads = await reading;
  const lists = reads.flatMap(answered);
  if (searches.length > 0 && lists.length === 0) return attempt(() => Promise.reject((reads[0] as PromiseRejectedResult).reason));
  const sort = query.sort ?? 'price_asc';
  const lines = mergeLines(lists, sort, perVendor);
  const items = band ? addLines(lines, dearer.flatMap(answered).flat().filter(band.has), sort, perVendor) : lines;
  return { ok: true, value: { items, total: items.length, page: 1, limit: items.length } };
}

/** Lines one catalog page holds, and the pages read of each spelling: "lehmeyun", the most written one, has 234 lines in Montevideo. */
const SPELLING_PAGE = 100;
const SPELLING_PAGES = 3;

interface SpellingRules {
  /** Lines that count, checked before they are counted and paged. */
  keep?: (hit: ProductHit) => boolean;
  /** Lines read of each place when `keep` drops some of them (the catalog takes 20 at most). */
  readPerVendor?: number;
  /** Only these branches, in the lists the catalog takes (lib/branch-search.ts): each list is a read of its own, and none is an empty answer. */
  branches?: readonly string[];
  /** Catalog pages read of each spelling. One is enough for the first 100 lines in the asked order. */
  pages?: number;
  /** The visitor chose their cards: the lines read are put in the order of what they pay; past them, the catalog's own goes on. */
  cards?: {
    rank: (hits: readonly ProductHit[]) => ProductHit[];
    /** What they pay for a line. */
    pay: (hit: ProductHit) => number;
    /** The dearer lines that their cards bring under the highest price asked for. */
    band: CardBand | null;
  };
}

/** `least`: with the visitor's cards, the lowest price they pay among the lines read. */
type SpellingSearch = ProductSearch & { least?: number };

/**
 * A search by words that also reads the other spellings of a dish ("burek" →
 * "bureca", lib/spelling-groups.ts) and shows them all as one list: in one
 * order, counted together and with its own pages.
 */
export async function searchSpellings(
  query: ProductQuery & { perVendor: number; limit: number },
  others: readonly string[],
  { keep, readPerVendor = query.perVendor, pages: most = SPELLING_PAGES, cards, branches }: SpellingRules = {},
): Promise<Result<SpellingSearch>> {
  const page = query.page ?? 1;
  const start = (page - 1) * query.limit;
  const plain = others.length === 0 && !keep && !branches;
  if (plain && !cards && query.limit <= SPELLING_PAGE) return attempt(() => searchProducts(query));
  if (branches?.length === 0) return { ok: true, value: { items: [], total: 0, page, limit: query.limit, stats: summarize([]) } };
  const readList = async (q: string | undefined, prices: Partial<ProductQuery>, vendorId?: string, perVendor: number | null = readPerVendor) => {
    const read = (page: number) => searchProducts({ ...query, ...prices, q, vendorId, page, perVendor: perVendor ?? undefined, limit: SPELLING_PAGE });
    const first = await read(1);
    const pages = Math.max(1, Math.ceil(first.total / SPELLING_PAGE));
    const later = await Promise.allSettled(Array.from({ length: Math.min(pages, most) - 1 }, (_, index) => read(index + 2)));
    const rest = later.flatMap(answered);
    return { first, items: [first, ...rest].flatMap((page) => page.items), complete: rest.length + 1 === pages };
  };
  const readAll = async (q: string | undefined, prices: Partial<ProductQuery> = {}) => {
    if (!branches) return readList(q, prices);
    const reads = await Promise.allSettled(branches.map((ids) => readList(q, prices, ids)));
    const lists = reads.flatMap(answered);
    // One list that fails leaves the others; all of them is an error, as with a single read.
    if (lists.length === 0) throw (reads[0] as PromiseRejectedResult).reason;
    let complete = lists.length === reads.length;
    let asked = readPerVendor;
    let last = lists;
    for (const { lines, branches: size } of keep ? DEEPER : []) {
      if (lines !== null && lines <= asked) continue;
      const deeper = deeperBatches(
        last.flatMap(({ items }) => items),
        keep!,
        asked,
        size,
      );
      const again = await Promise.allSettled(deeper.batches.map((ids) => readList(q, prices, ids, lines)));
      last = again.flatMap(answered);
      lists.push(...last);
      complete &&= deeper.all && last.length === again.length;
      asked = lines ?? asked;
    }
    return { first: lists[0].first, items: lists.flatMap(({ items }) => items), complete: complete && lists.every((list) => list.complete) };
  };
  const words = [query.q, ...others];
  const band = cards?.band;
  const reading = Promise.allSettled(words.map((q) => readAll(q)));
  const dearer = band ? await Promise.allSettled(words.map((q) => readAll(q, { ...band.prices, sort: 'price_asc' }))) : [];
  const [typed, ...reads] = await reading;
  if (typed.status === 'rejected') return attempt(() => Promise.reject(typed.reason));
  const lists = [typed.value, ...reads.flatMap(answered)];
  const sort = query.sort ?? 'price_asc';
  const inPrice = mergeLines(
    lists.map((list) => (keep ? list.items.filter(keep) : list.items)),
    sort,
    query.perVendor,
  );
  const extra = band ? dearer.flatMap(answered).flatMap(({ items }) => items.filter((hit) => band.has(hit) && (!keep || keep(hit)))) : [];
  const merged = extra.length > 0 ? addLines(inPrice, extra, sort, query.perVendor) : inPrice;
  const items = cards ? cards.rank(merged) : merged;
  const shown = items.slice(start, start + query.limit);
  const least = cards && items.length > 0 ? { least: Math.min(...items.map(cards.pay)) } : {};
  if (!plain) {
    const complete = lists.length === words.length && lists.every((list) => list.complete);
    return { ok: true, value: { items: shown, total: items.length, page, limit: query.limit, stats: complete ? summarize(onlyPriced(items)) : undefined, ...least } };
  }
  // One search with nothing left out: the catalog counted it whole, also what was not read.
  const { total: listed, stats: whole } = typed.value.first;
  const added = items.length - inPrice.length;
  const read = Math.min(listed, most * SPELLING_PAGE);
  // The catalog's numbers leave out what the cards bring: with every line at hand, count them here.
  const stats = added > 0 && typed.value.complete && read === listed ? summarize(onlyPriced(items)) : whole;
  const counted = { total: listed + added, page, limit: query.limit, stats, ...least };
  const want = Math.min(query.limit - shown.length, listed - read);
  // More than the catalog gives in one answer (the map) is what the pages read hold, no more.
  if (want <= 0 || query.limit > SPELLING_PAGE) return { ok: true, value: { ...counted, items: shown } };
  // Past the lines read, the catalog's own order goes on where they ended.
  const from = read + Math.max(0, start - items.length);
  const first = Math.floor(from / query.limit);
  const last = Math.floor((from + want - 1) / query.limit);
  const tail = await attempt(() => Promise.all(Array.from({ length: last - first + 1 }, (_, index) => searchProducts({ ...query, page: first + index + 1 }))));
  if (!tail.ok) return tail;
  const at = from - first * query.limit;
  return { ok: true, value: { ...counted, items: [...shown, ...tail.value.flatMap(({ items }) => items).slice(at, at + want)] } };
}

interface OwnMenuLines {
  items: PlaceProductHit[];
  /** Those are all there is: nothing failed nor was cut. */
  complete: boolean;
}

/**
 * The lines of places' own menus for a search by words: those of the words as
 * typed and, when they leave room, of the dish's other spellings, in one
 * order. `keep` says which lines count (a diet, a type of food): more are
 * read then, since the catalog cannot tell them apart. `order` takes the place
 * of the catalog's (prices with the visitor's cards) and reads as many; `band`
 * adds the dearer lines those cards bring under the highest price asked for. An
 * extra of the page: a search that fails adds nothing.
 */
export async function searchOwnMenus(
  query: PlaceProductQuery & { q: string; sort: 'distance' | 'price_asc'; limit: number },
  others: readonly string[],
  keep?: (hit: PlaceProductHit) => boolean,
  order?: (a: PlaceProductHit, b: PlaceProductHit) => number,
  band: CardBand | null = null,
): Promise<OwnMenuLines> {
  const readOne = async (q: string, prices: Partial<PlaceProductQuery> = {}): Promise<OwnMenuLines> => {
    const answer = await attempt(() => searchPlaceProducts({ match: 'name', ...query, ...prices, q, limit: keep || order || band ? CARTA_PAGE : query.limit }));
    if (!answer.ok) return { items: [], complete: false };
    const { items, total } = answer.value;
    return { items: keep ? items.filter(keep) : items, complete: total <= items.length };
  };
  const read = async (q: string): Promise<OwnMenuLines> => {
    const [inPrice, dearer] = await Promise.all([readOne(q), band ? readOne(q, band.prices) : null]);
    const items = dearer && band ? [...inPrice.items, ...dearer.items.filter(band.hasAtPlace)].sort(ownMenuOrder(query.sort)) : inPrice.items;
    return { items: order ? [...items].sort(order) : items, complete: inPrice.complete && dearer?.complete !== false };
  };
  const typed = await read(query.q);
  if (typed.items.length >= query.limit) return { items: typed.items.slice(0, query.limit), complete: typed.complete && others.length === 0 && typed.items.length === query.limit };
  if (others.length === 0) return typed;
  const reads = [typed, ...(await Promise.all(others.map(read)))];
  const all = new Map(reads.flatMap(({ items }) => items).map((hit) => [hit.product.id, hit]));
  return { items: [...all.values()].sort(order ?? ownMenuOrder(query.sort)).slice(0, query.limit), complete: all.size <= query.limit && reads.every(({ complete }) => complete) };
}

/** The catalog's statistics over the query would count rows that are not the dish: summarize the dish's own rows. */
function countsOwnRows(dish: Dish): boolean {
  return !dish.curated || dish.rule !== null || dish.slug === 'hamburguesa';
}

function dishFilters(dish: Dish, location: Location, q: string) {
  return { q, match: 'name' as const, exclude: dish.exclude, ...location };
}

/** What a catalog row says about itself, for productIsDish. */
export function menuLine(hit: ProductHit): MenuLine {
  return { ...hitRef(hit), description: hit.product.description, place: hit.vendor.name, image: hit.product.image };
}

/** The rows of a dish search that really are the dish (or drink). */
function dishHits(dish: Dish, items: ProductHit[]): ProductHit[] {
  return onlyPriced(items, { drinks: dish.drinkType !== null }).filter((hit) => productIsDish(dish, menuLine(hit)));
}

/** Own-menu lines read for one dish page: 300, about the most any dish has (milanesa: 303 in the country, 2026-12-21). */
const CARTA_PAGES = 3;
const CARTA_PAGE = 100;

/** A line of a place's own menu that is the dish, in pesos, with a known place. */
export function cartaIsDish(dish: Dish | undefined, { product, place }: PlaceProductHit): boolean {
  if (!place || product.currency !== 'UYU' || !(product.price > 0)) return false;
  const line = placeRef(product, place);
  if (isHeld(line, product.price)) return false;
  return !dish || productIsDish(dish, { ...line, description: product.description, place: place.name, image: product.image });
}

/** One search of own menus, its first `pages` pages (the rest read together once the first says how many there are). */
export async function cartaLines(query: Omit<PlaceProductQuery, 'page' | 'limit'>, pages = 1): Promise<PlaceProductHit[]> {
  return (await readCarta(query, pages)).items;
}

/** The same, and whether those pages were all there is. */
async function readCarta(query: Omit<PlaceProductQuery, 'page' | 'limit'>, pages: number): Promise<OwnMenuLines> {
  const first = await ownProducts({ ...query, limit: CARTA_PAGE, page: 1 });
  const last = Math.min(pages, Math.ceil(first.total / CARTA_PAGE));
  const rest = await Promise.all(Array.from({ length: Math.max(0, last - 1) }, (_, index) => ownProducts({ ...query, limit: CARTA_PAGE, page: index + 2 })));
  return { items: [first, ...rest].flatMap((answer) => answer.items), complete: first.total <= pages * CARTA_PAGE };
}

/**
 * The dish on places' own menus, on the delivery app or not, from each of
 * the dish's searches (the first one read deeper). A failure is no rows, not
 * an error: the app rows still make the page.
 */
export async function dishCartaLines(dish: Dish, location: Location): Promise<PlaceProductHit[]> {
  return (await readOwnMenus(dish, location)).items;
}

const readOwnMenus = cache(async (dish: Dish, location: Location): Promise<OwnMenuLines & { failed?: true }> => {
  const area = await areaOfRareDish(dish, location);
  if (area) {
    const country = await askCarta(dish, NATIONWIDE);
    // The catalog is not answering: asking it again for the area would only make the visitor wait twice.
    if (country.complete || country.failed) return { ...country, items: placeHitsIn(area, country.items) };
  }
  return askCarta(dish, location);
});

const askCarta = cache(async (dish: Dish, location: Location): Promise<OwnMenuLines & { failed?: true }> => {
  try {
    const searches = await Promise.all(
      dish.queries.map((q, index) => readCarta({ q, match: 'name', exclude: dish.exclude, ...location, sort: 'price_asc' }, index === 0 ? CARTA_PAGES : 1)),
    );
    const seen = new Set<string>();
    const items = searches
      .flatMap((search) => search.items)
      .filter((hit) => {
        const key = `${hit.place?.id}|${hit.product.id}`;
        return cartaIsDish(dish, hit) && !seen.has(key) && seen.add(key);
      });
    return { items, complete: searches.every(({ complete }) => complete) };
  } catch (error) {
    console.error('[catalog] own menus:', error instanceof Error ? error.message : JSON.stringify(error));
    return { items: [], complete: false, failed: true };
  }
});

/**
 * The table of a dish page: every app line of the dish (dishLines; the
 * one-per-place offers when that read fails) with the price on the place's
 * own menu when it lists the same line, plus the own-menu lines of places
 * whose app menu does not show the dish or that are not on the app.
 */
export async function dishRows(dish: Dish, location: Location): Promise<OfferRow[]> {
  const { rows } = await dishTable(dish, location);
  // "Apto celíacos" leaves out what could not be checked: not for half an hour.
  if (rows.some(({ kitchen }) => kitchen === 'unread')) await renderAgainSoon();
  return rows;
}

/**
 * Which of these areas hold so few places of the dish that their page is not
 * indexed, by the numbers that page works out for itself. Google had read
 * 2,663 such pages and indexed 833 of the whole site (Search Console,
 * 2026-12-24), so the chips that lead to them say `nofollow`. Only for a dish
 * whose country answer is whole: the areas are cut out of it and the catalog
 * is asked nothing more. For any other nobody knows, and none is returned.
 */
export async function thinAreas(dish: Dish, areas: readonly { slug: string; location: Location }[]): Promise<Set<string>> {
  if (areas.length === 0 || !(await areaOfRareDish(dish, areas[0].location))) return new Set();
  const [app, own] = await Promise.all([askDish(dish, NATIONWIDE, true), askCarta(dish, NATIONWIDE)]);
  if (!app.ok || !app.value.complete || !own.complete) return new Set();
  const thin = await Promise.all(
    areas.map(async ({ slug, location }) => {
      const [offers, rows] = await Promise.all([dishOffers(dish, location), dishRows(dish, location)]);
      return offers.ok && dishNumbers(offers.value, rows).places < MIN_INDEXED_PLACES ? [slug] : [];
    }),
  );
  return new Set(thin.flat());
}

/** The rows of dishRows, whether each side, the app and the own menus, was read whole, and whether only liquor stores sell it. */
const dishTable = cache(async (dish: Dish, location: Location): Promise<{ rows: OfferRow[]; appComplete: boolean; ownMenusComplete: boolean; onlyShops: boolean }> => {
  const [reading, offers, own, carta] = await Promise.all([readDish(dish, location), dishOffers(dish, location), ownMenus(), readOwnMenus(dish, location)]);
  const app = reading.ok ? reading.value.lines : offers.ok ? offers.value.hits : [];
  const sellers = new Set(app.map((hit) => hit.vendor.id));
  const appComplete = reading.ok && reading.value.complete;
  const lines = linesOffApp(carta.items, sellers, appComplete);
  const [kitchenOf, discounts] = await Promise.all([kitchensOf(app, lines), cardDiscounts()]);
  return {
    rows: [...offerRows(app, own, kitchenOf, discounts), ...cartaRows(lines, kitchenOf, discounts)],
    appComplete,
    ownMenusComplete: carta.complete,
    onlyShops: onlyShopsSell(sellers, lines),
  };
});

/**
 * The same rows for what is not a page: the daily reading of followed dishes
 * (lib/follow/read.ts) and the quick view (lib/preview-data.ts). `whole`: they
 * are every place that sells it; `failed`: the own menus could not be read.
 * Null when the app side could not. It asks once for each side: outside a page's render React keeps
 * no answer, and dishTable would ask twice.
 */
export async function dishSellers(dish: Dish, location: Location, { kitchens = true } = {}): Promise<{ rows: OfferRow[]; whole: boolean; failed: boolean } | null> {
  const [reading, own, carta] = await Promise.all([readDish(dish, location), ownMenus(), readOwnMenus(dish, location)]);
  if (!reading.ok) return null;
  const { lines, complete } = reading.value;
  const sellers = new Set(lines.map((hit) => hit.vendor.id));
  const ownLines = linesOffApp(carta.items, sellers, complete);
  // Nobody waits for the daily reading, so it takes the whole answer, however slow; the quick view asks for none, and says of a gluten-free line that the place has to be asked.
  const kitchenOf = kitchens && [...lines, ...ownLines].some(maybeGlutenFree) ? await kitchensRead() : UNREAD;
  return { rows: [...offerRows(lines, own, kitchenOf), ...cartaRows(ownLines, kitchenOf)], whole: complete && carta.complete, failed: carta.failed === true || own.size === 0 };
}

/** Dishes without a price one search answers: a place that names eight pizzas does not hide the other places. */
const UNPRICED_POOL = 100;
/** The longest a visitor waits for an extra of the page; `next build` has none waiting. */
const EXTRA_WAIT_MS = process.env.NEXT_PHASE === 'phase-production-build' ? 60_000 : 2500;

/** What places name without a price for some searches. An extra of the page: a search that fails or takes too long adds nothing. */
export async function searchUnpriced(words: readonly string[], location: Location, exclude?: string[]): Promise<PlaceDishHit[]> {
  const searches = Promise.all(words.map((q) => attempt(() => searchPlaceDishes({ q, exclude, ...location, limit: UNPRICED_POOL }))));
  return (await within(EXTRA_WAIT_MS, searches, [])).flatMap((search) => (search.ok ? search.value.items : []));
}

/** Places asked for a search that may be a restaurant's name: the ones it names are picked among them (`placesNamed`). */
const NAMED_POOL = 20;

/** Places Google Maps lists for some words, anywhere in the country. An extra of the search page: one that fails or takes too long adds nothing. */
export async function searchPlaceNames(q: string): Promise<Place[]> {
  const search = await within(
    EXTRA_WAIT_MS,
    attempt(() => searchPlaces({ q, limit: NAMED_POOL })),
    null,
  );
  return search?.ok ? search.value.items : [];
}

/**
 * Whether the app's lines read for a location can say that a place there has
 * none. Not around a point: the app and Google put a place some metres apart,
 * so one at the edge may have its price just outside the circle. Nor in a
 * city: they file 23 places in different ones (Maldonado, Punta del Este), none
 * of them in Montevideo (2026-12-27).
 */
export const coversApp = ({ radiusKm, city }: Location) => radiusKm == null && (!city || city === DEFAULT_ZONE);

/** Places that make a dish and do not publish its price. Liquor stores only for what nobody else sells, like the rows (linesOffApp). */
export async function unpricedPlaces(dish: Dish, location: Location): Promise<UnpricedRow[]> {
  const [{ rows, appComplete, ownMenusComplete, onlyShops }, hits] = await Promise.all([dishTable(dish, location), searchUnpriced(dish.queries, location, dish.exclude)]);
  return unpricedRows(
    hits.filter(
      ({ dish: line, place }) =>
        (onlyShops || !(place && kindInfo(place.kind).shop)) && productIsDish(dish, { ...placeRef(line, place), description: line.description, place: place?.name }),
    ),
    { ids: pricedPlaces(rows), appComplete: appComplete && coversApp(location), ownMenusComplete },
  );
}

/** A row's photo and what the photo model saw in it: a logo or a picture without food does not count as the line's photo. */
function photoFields(image: string | null): Pick<OfferRow, 'image' | 'look'> {
  const insight = photoInsight(image);
  return { image: showsFood(insight) ? image : null, look: offerLook(insight) };
}

/**
 * The lines of a dish around a point, for a visitor's address: the places
 * within `radiusKm`, by default the distance they usually deliver, read again because a dish page
 * only holds the cheapest of its city. Unlike dishRows, a catalog that does
 * not answer is an error, not an empty barrio. `complete` is false when more
 * places sell it there than one page reads: the nearest ones are in.
 */
export async function nearRows(dish: Dish, point: { lat: number; lng: number }, radiusKm = DELIVERY_RADIUS_KM): Promise<Result<{ rows: OfferRow[]; complete: boolean }>> {
  const location: Location = { ...point, radiusKm };
  const [reading, own, carta] = await Promise.all([readDish(dish, location), ownMenus(), dishCartaLines(dish, location)]);
  if (!reading.ok) return reading;
  const sellers = new Set(reading.value.lines.map((hit) => hit.vendor.id));
  const { lines, complete } = reading.value;
  const ownLines = linesOffApp(carta, sellers, complete);
  const [kitchenOf, discounts] = await Promise.all([kitchensOf(lines, ownLines), cardDiscounts()]);
  return { ok: true, value: { rows: [...offerRows(lines, own, kitchenOf, discounts), ...cartaRows(ownLines, kitchenOf, discounts)], complete } };
}

const maybeGlutenFree = ({ product }: { product: MenuWords }) => fitsDiets(dietsOfLine(product), ['sin-tacc']);
/** Nobody asked, or no answer yet: never taken for a kitchen that says nothing. */
const UNREAD: KitchenOf = () => 'unread';

/** What the businesses of some lines tell people with coeliac disease. The catalog is asked only when a line is, or may be, gluten free. */
export async function kitchensOf(...hits: (ProductHit | PlaceProductHit)[][]): Promise<KitchenOf> {
  return hits.flat().some(maybeGlutenFree) ? within(EXTRA_WAIT_MS, kitchensRead(), UNREAD) : UNREAD;
}

/**
 * For the page of a menu: the diets of each line and, on the gluten-free ones,
 * what its business tells people with coeliac disease, on another line of this
 * menu or on another menu of its own. `owners`: whose menu it is (a chain has many).
 */
export async function dietsOnMenu(lines: readonly MenuWords[], owners: readonly MenuOwner[]): Promise<typeof dietsOfLine> {
  const first = lines.find((product) => maybeGlutenFree({ product }));
  if (!first) return dietsOfLine;
  const kitchenOf = await within(EXTRA_WAIT_MS, kitchensRead(), UNREAD);
  const said = lines.some(warnsCoeliacs) ? ['warns' as const] : owners.map((owner) => kitchenOf({ ...owner, product: first }));
  const kitchen = said.includes('warns') ? 'warns' : said.length === 0 || said.includes('unread') ? 'unread' : 'clean';
  if (kitchen === 'unread') await renderAgainSoon();
  return (line) => ({ ...dietsOfLine(line), ...(maybeGlutenFree({ product: line }) ? { kitchen } : {}) });
}

/** The diets of a line and, when it is or may be gluten free, what its kitchen tells people with coeliac disease. */
function dietFields(hit: ProductHit | PlaceProductHit, kitchenOf: KitchenOf): Pick<OfferRow, 'diets' | 'ask' | 'coeliac' | 'kitchen'> {
  const line = dietsOfLine(hit.product);
  // A line in doubt (`ask`) never warns by itself: it would not be in doubt (lib/taxonomy/diet-asks.ts).
  const warns = line.coeliac !== undefined && line.coeliac !== 'apto';
  const kitchen = warns ? 'warns' : maybeGlutenFree(hit) ? kitchenOf(hit) : undefined;
  return { ...line, ...(kitchen ? { kitchen } : {}) };
}

/** What paying with a card takes off at a place, for its rows. */
function cardFields(place: Spot, discounts?: DiscountFinder): Pick<OfferRow, 'cards'> {
  const cards = discounts?.summary(place);
  return cards ? { cards } : {};
}

/** Table rows as the browser needs them (lib/offer-table.ts): no descriptions; direct orders and own-menu prices worked out here. */
export function offerRows(lines: ProductHit[], own?: OwnMenus, kitchenOf = UNREAD, discounts?: DiscountFinder): OfferRow[] {
  return lines.map((hit) => {
    const { product, vendor } = hit;
    const menu = own?.get(vendor.id);
    const ownPrice = ownPriceOf(menu?.prices, product);
    return {
      key: `${vendor.id}-${product.id}`,
      source: 'app' as const,
      href: `/local/${vendor.id}`,
      vendorId: vendor.id,
      vendor: vendor.name,
      productId: product.id,
      product: product.name,
      price: product.price!,
      ownPrice,
      ownHref: ownPrice != null ? menu!.href : null,
      originalPrice: product.originalPrice != null && product.originalPrice > product.price! ? product.originalPrice : null,
      units: product.units && product.units > 1 ? product.units : null,
      unitPrice: product.units && product.units > 1 ? (product.unitPrice ?? null) : null,
      ...photoFields(product.image),
      ...dietFields(hit, kitchenOf),
      observedAt: product.observedAt,
      street: vendor.address?.street ?? null,
      distanceMeters: vendor.distanceMeters,
      lat: vendor.lat,
      lng: vendor.lng,
      delivers: appHandover(vendor.deliveryMethods)?.delivery ?? null,
      city: vendor.city,
      rating: vendor.rating && vendor.ratingCount ? vendor.rating : null,
      direct: acceptsDirectOrders(vendor),
      order: orderChannels(directOrder(vendor), vendor.url),
      ...(phoneSearch(vendor) ? { noPhone: true as const } : {}),
      ...cardFields(vendor, discounts),
    };
  });
}

/**
 * Rows for lines of places' own menus. No source says whether the place
 * delivers what is only there, so `delivers` stays null; a phone is a way to
 * ask and to order.
 */
export function cartaRows(lines: PlaceProductHit[], kitchenOf = UNREAD, discounts?: DiscountFinder): OfferRow[] {
  return lines.flatMap((hit) => {
    const { product, place } = hit;
    return place
      ? [
          {
            key: `carta-${place.id}-${product.id}`,
            source: 'carta' as const,
            ...(place.vendorIds.length > 0 ? { onApp: true as const } : {}),
            href: `${placePath(place)}#carta`,
            vendorId: `carta:${place.id}`,
            vendor: place.name,
            productId: product.id,
            product: product.name,
            price: product.price,
            ownPrice: null,
            ownHref: null,
            originalPrice: null,
            units: product.units && product.units > 1 ? product.units : null,
            unitPrice: product.units && product.units > 1 ? (product.unitPrice ?? null) : null,
            ...photoFields(product.image ?? null),
            ...dietFields(hit, kitchenOf),
            observedAt: product.seenAt,
            street: place.street,
            distanceMeters: place.distanceMeters,
            lat: place.lat,
            lng: place.lng,
            delivers: null,
            city: place.city,
            rating: place.rating && place.ratingCount ? place.rating : null,
            direct: Boolean(place.phone),
            order: orderChannels(placeDirectOrder(place)),
            // The place comes from Google Maps itself: no phone here means it lists none.
            ...(place.phone ? {} : { noPhone: true as const }),
            ...cardFields(place, discounts),
          },
        ]
      : [];
  });
}

/** Pages of 100 read at most by everyOffer: 500 places, more than any dish has in one city. */
const MAX_OFFER_PAGES = 5;

/**
 * Every place selling a dish in a location, one row each (its cheapest line,
 * by piece for dishes sold by the unit). Unlike dishOffers, it reads every
 * page, so quantiles over the rows are not skewed to the cheap end.
 */
export const everyOffer = cache(async (dish: Dish, location: Location): Promise<Result<ProductHit[]>> =>
  attempt(async () => {
    if (dish.slug === 'hamburguesa') {
      const { items, truncated } = await burgerOffers(dish, location);
      if (truncated) throw new Error('Incomplete burger sample');
      return items;
    }
    const items: ProductHit[] = [];
    for (let page = 1; page <= MAX_OFFER_PAGES; page++) {
      const search = await searchProducts({
        ...dishFilters(dish, location, dish.query),
        perVendor: 1,
        sort: dish.byUnit ? 'unit_price_asc' : 'price_asc',
        limit: OFFER_POOL,
        page,
      });
      items.push(...search.items);
      if (search.items.length < OFFER_POOL) break;
    }
    return dishHits(dish, items);
  }),
);

/** Price summary of a dish in a place; null when the catalog cannot answer, or when only the cheapest part of the answer was read ("milanesa" in Montevideo: $338 in 32 places instead of $520 in 195). */
export const dishSummary = cache(async (dish: Dish, location: Location = NATIONWIDE): Promise<PriceSummary | null> => {
  const answer = await dishOffers(dish, location);
  return answer.ok && answer.value.complete ? answer.value.summary : null;
});

/** Every city at once, for nationwide reads (one object, so React's cache can share the answer). */
export const NATIONWIDE: Location = {};

export interface CityGroups {
  /** Most places first. */
  groups: PriceGroup[];
  /** false: grouped from a read that ran out of pages, so the count and the price of each city are of its cheap end. */
  complete: boolean;
}

/** Price summary of a dish in every city that sells it. */
export const dishByCity = cache(async (dish: Dish): Promise<Result<CityGroups>> => {
  if (countsOwnRows(dish)) {
    // Grouped from the dish's own rows, so a broad word does not count other dishes.
    const offers = await dishOffers(dish, NATIONWIDE);
    if (!offers.ok) return offers;
    const byCity = new Map<string, ProductHit[]>();
    for (const hit of offers.value.hits) if (hit.vendor.city) byCity.set(hit.vendor.city, [...(byCity.get(hit.vendor.city) ?? []), hit]);
    const groups = [...byCity].map(([city, hits]) => ({ city, ...summarize(hits) })).sort((a, b) => b.vendors - a.vendors);
    return { ok: true, value: { groups, complete: offers.value.complete } };
  }
  return attempt(async () => {
    const { groups } = await priceStats({ q: dish.query, match: 'name', exclude: dish.exclude }, 'city');
    return { groups: groups.filter((group) => group.city && group.vendors > 0).sort((a, b) => b.vendors - a.vendors), complete: true };
  });
});

/**
 * Price changes worth showing. A change needs a dated previous reading (many
 * first readings are compared with a price of unknown date), a product worth
 * at least $150 before, and a jump between -60 % and +300 %: beyond that it is
 * almost always a different portion or product under the same name.
 * Repeated rows (same product, place and time) are dropped.
 */
export function comparableChanges(items: PriceChange[]): PriceChange[] {
  const seenKeys = new Set<string>();
  return items.filter((change) => {
    const key = `${change.vendor.id}|${change.product.id}|${change.at}`;
    if (seenKeys.has(key)) return false;
    seenKeys.add(key);
    return (
      change.kind === 'price' &&
      change.previousObservedAt != null &&
      change.changePct != null &&
      change.changePct >= -60 &&
      change.changePct <= 300 &&
      (change.previousPrice ?? 0) >= 150
    );
  });
}
