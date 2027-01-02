import type { PlaceProductHit, ProductHit, ProductSort } from './catalog';

/**
 * Ordering and merging of catalog lines read by several searches, the same
 * way the catalog orders one search. Pure functions only.
 */

const unitPrice = (hit: ProductHit) => hit.product.unitPrice ?? hit.product.price ?? Infinity;
const price = (hit: ProductHit) => hit.product.price ?? Infinity;

/** The catalog's order for `sort`; lines missing the value go last. */
export function lineOrder(sort: ProductSort): (a: ProductHit, b: ProductHit) => number {
  switch (sort) {
    case 'price_asc':
      return (a, b) => price(a) - price(b);
    case 'price_desc':
      return (a, b) => (b.product.price ?? -Infinity) - (a.product.price ?? -Infinity);
    case 'unit_price_asc':
      return (a, b) => unitPrice(a) - unitPrice(b);
    case 'unit_price_desc':
      return (a, b) => (b.product.unitPrice ?? b.product.price ?? -Infinity) - (a.product.unitPrice ?? a.product.price ?? -Infinity);
    case 'distance':
      return (a, b) => (a.vendor.distanceMeters ?? Infinity) - (b.vendor.distanceMeters ?? Infinity);
    case 'discount':
      return (a, b) => (b.product.discountPct ?? 0) - (a.product.discountPct ?? 0);
    case 'newest':
      return (a, b) => Date.parse(b.product.observedAt) - Date.parse(a.product.observedAt);
  }
}

/** The order the catalog gives lines of own menus: by price, pesos before dollars, after the distance when asked for. */
export function ownMenuOrder(sort: 'distance' | 'price_asc'): (a: PlaceProductHit, b: PlaceProductHit) => number {
  const byPrice = (a: PlaceProductHit, b: PlaceProductHit) => Number(a.product.currency === 'USD') - Number(b.product.currency === 'USD') || a.product.price - b.product.price;
  if (sort === 'price_asc') return byPrice;
  const away = (hit: PlaceProductHit) => hit.place?.distanceMeters ?? Number.MAX_SAFE_INTEGER;
  return (a, b) => away(a) - away(b) || byPrice(a, b);
}

/** Several searches' lines as one: no repeats, in `sort` order, at most `perVendor` per place. */
export function mergeLines(lists: readonly ProductHit[][], sort: ProductSort, perVendor: number): ProductHit[] {
  const seen = new Set<string>();
  const unique = lists.flat().filter((hit) => {
    const key = `${hit.vendor.id}|${hit.product.id}`;
    return !seen.has(key) && seen.add(key);
  });
  // Array.prototype.sort is stable: ties keep the order the searches gave.
  unique.sort(lineOrder(sort));
  const perPlace = new Map<string, number>();
  return unique.filter((hit) => {
    const count = perPlace.get(hit.vendor.id) ?? 0;
    perPlace.set(hit.vendor.id, count + 1);
    return count < perVendor;
  });
}

/** `lines` with those of `extra` that fit beside them, at most `perVendor` per place: an extra line never takes the room of one already there. */
export function addLines(lines: readonly ProductHit[], extra: readonly ProductHit[], sort: ProductSort, perVendor: number): ProductHit[] {
  const perPlace = new Map<string, number>();
  for (const { vendor } of lines) perPlace.set(vendor.id, (perPlace.get(vendor.id) ?? 0) + 1);
  const added = mergeLines([[...extra]], 'price_asc', perVendor).filter(({ vendor }) => {
    const count = perPlace.get(vendor.id) ?? 0;
    perPlace.set(vendor.id, count + 1);
    return count < perVendor;
  });
  return mergeLines([[...lines], added], sort, Infinity);
}

interface KindOf {
  category: string;
  drinkType: string | null;
}

/**
 * Up to `size` dishes to read for a search with no words: taken in turns from
 * each chosen type of food or drink (`kinds`), in the order given (most sold
 * first), so "pizzas + cervezas" reads both and not only pizzas. With no
 * chosen kind (cuisine or rarity only), the first `size`.
 */
export function kindSample<T extends KindOf>(dishes: readonly T[], kinds: readonly string[], size: number): T[] {
  if (kinds.length === 0) return dishes.slice(0, size);
  const queues = kinds.map((kind) => dishes.filter((dish) => dish.category === kind || dish.drinkType === kind));
  const picked = new Set<T>();
  for (let round = 0; picked.size < size && queues.some((queue) => round < queue.length); round++) {
    for (const queue of queues) {
      if (picked.size >= size) break;
      const dish = queue[round];
      if (dish) picked.add(dish);
    }
  }
  return dishes.filter((dish) => picked.has(dish));
}
