import 'server-only';
import { cache } from 'react';
import { priceStats, searchProducts, type Location, type PriceChange, type PriceGroup, type PriceSummary, type ProductHit } from './catalog';
import { productIsDish, type Dish } from './dish';
import { isDishProduct, isDrinkProduct } from './taxonomy';

/** Menus older than this are not shown as current prices. */
export const FRESH_DAYS = 30;

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export async function attempt<T>(work: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    console.error('[catalog]', error instanceof Error ? error.message : JSON.stringify(error));
    return { ok: false, error: 'No pudimos leer los precios en este momento. Probá de nuevo en un rato.' };
  }
}

/** Rows with a real price that are a dish (or, with `drinks`, a drink), not an add-on ("Agregá huevo frito", $45). */
export function onlyPriced(hits: ProductHit[], { drinks = false }: { drinks?: boolean } = {}): ProductHit[] {
  return hits.filter((hit) => hit.product.price != null && hit.product.price > 0 && (isDishProduct(hit.product.name) || (drinks && isDrinkProduct(hit.product.name))));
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
}

/** How many rows a dish query reads: enough to rank every place of a city after filtering. */
const OFFER_POOL = 100;

/**
 * Places that sell a dish in a location. Curated dishes keep the catalog's
 * own price statistics; classifier dishes count only the rows that classify
 * as that dish, so the numbers and the list always agree.
 */
export const dishOffers = cache(async (dish: Dish, location: Location, sort: 'price_asc' | 'distance' = 'price_asc'): Promise<Result<DishOffers>> =>
  attempt(async () => {
    const filters = dishFilters(dish, location);
    const order = sort === 'price_asc' && dish.byUnit ? 'unit_price_asc' : sort;
    const [search, stats] = await Promise.all([searchProducts({ ...filters, perVendor: 1, sort: order, limit: OFFER_POOL }), dish.curated ? priceStats(filters) : null]);
    const hits = dishHits(dish, search.items);
    return { hits, summary: stats ? stats.overall : summarize(hits) };
  }),
);

function dishFilters(dish: Dish, location: Location) {
  return { q: dish.query, match: 'name' as const, exclude: dish.exclude, ...location };
}

/** The rows of a dish search that really are the dish (or drink). */
function dishHits(dish: Dish, items: ProductHit[]): ProductHit[] {
  return onlyPriced(items, { drinks: dish.drinkType !== null }).filter((hit) => productIsDish(dish, hit.product.name));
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
    const items: ProductHit[] = [];
    for (let page = 1; page <= MAX_OFFER_PAGES; page++) {
      const search = await searchProducts({ ...dishFilters(dish, location), perVendor: 1, sort: dish.byUnit ? 'unit_price_asc' : 'price_asc', limit: OFFER_POOL, page });
      items.push(...search.items);
      if (search.items.length < OFFER_POOL) break;
    }
    return dishHits(dish, items);
  }),
);

/** Price summary of a dish in a place; null when the catalog cannot answer. */
export const dishSummary = cache(async (dish: Dish, location: Location = {}): Promise<PriceSummary | null> => {
  const answer = await dishOffers(dish, location);
  return answer.ok ? answer.value.summary : null;
});

/** Price summary of a dish in every city that sells it, most places first. */
export const dishByCity = cache(async (dish: Dish): Promise<Result<PriceGroup[]>> =>
  attempt(async () => {
    const { groups } = await priceStats({ q: dish.query, match: 'name', exclude: dish.exclude }, 'city');
    return groups.filter((group) => group.city && group.vendors > 0).sort((a, b) => b.vendors - a.vendors);
  }),
);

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
