import 'server-only';
import { cache } from 'react';
import { priceStats, searchProducts, type Location, type PriceChange, type PriceGroup, type PriceSummary, type ProductHit, type ProductSearch } from './catalog';
import type { Dish } from './dishes';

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

/** Price summary of a dish in a place; null when the catalog cannot answer. */
export const dishSummary = cache(async (dish: Dish, location: Location = {}): Promise<PriceSummary | null> => {
  const answer = await attempt(() => priceStats({ q: dish.query, match: 'name', ...location }));
  return answer.ok ? answer.value.overall : null;
});

/** Cheapest places for a dish, one product per place. */
export const dishLadder = cache(async (dish: Dish, location: Location, limit = 6, sort: 'price_asc' | 'distance' = 'price_asc'): Promise<Result<ProductSearch>> =>
  attempt(() => searchProducts({ q: dish.query, match: 'name', perVendor: 1, sort, limit, ...location })),
);

export function onlyPriced(hits: ProductHit[]): ProductHit[] {
  return hits.filter((hit) => hit.product.price != null && hit.product.price > 0);
}

/** Price summary of a dish in every city that sells it, most places first. */
export const dishByCity = cache(async (dish: Dish): Promise<Result<PriceGroup[]>> =>
  attempt(async () => {
    const { groups } = await priceStats({ q: dish.query, match: 'name' }, 'city');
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
