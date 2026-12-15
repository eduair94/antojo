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
 * Price changes worth showing. The first menu we saw of a place can be
 * compared against a years-old price, which reads as +600 %: those rows,
 * changes without a previous observation and tiny items are left out.
 */
export function saneChanges(items: PriceChange[], maxPct = 80): PriceChange[] {
  return items.filter(
    (change) =>
      change.kind === 'price' && change.previousObservedAt != null && change.changePct != null && Math.abs(change.changePct) <= maxPct && (change.previousPrice ?? 0) >= 150,
  );
}
