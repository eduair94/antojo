import type { DiscountFinder, Spot } from './card-discounts';
import { bestPct, cardPrice, payPrice, weekdayInUruguay } from './card-price';
import type { PlaceProductHit, ProductHit, ProductSort } from './catalog';
import { myDeals } from './my-cards';
import type { OwnMenu } from './own-menus';
import { ownPriceOf } from './own-price';

/**
 * What the lines of a search cost whoever searches: the lowest of the app's
 * price, the place's own menu and, with the visitor's cards, the price those
 * make today (lib/card-price.ts). The orders and the price range of /buscar
 * read it. Pure, tested in tests/search-prices.test.ts.
 */

export interface SearchPricesInput {
  /** Own menus by app branch (lib/own-menus.ts). */
  own: ReadonlyMap<string, OwnMenu>;
  discounts: Pick<DiscountFinder, 'summary' | 'deals'>;
  /** The visitor's cards; empty when they chose none. */
  cards: ReadonlySet<string>;
  weekday?: number;
}

interface Range {
  min?: number;
  max?: number;
}

/** Orders that read a price, and what they sort by. */
const PRICE_SORTS: ReadonlySet<ProductSort> = new Set(['price_asc', 'price_desc', 'unit_price_asc', 'unit_price_desc']);
/** Orders the visitor's cards can change. */
export const cardsReorder = (sort: ProductSort): boolean => PRICE_SORTS.has(sort) || sort === 'discount';

const within = (price: number, { min, max }: Range) => (!min || price >= min) && (!max || price <= max);

export function searchPrices({ own, discounts, cards, weekday = weekdayInUruguay() }: SearchPricesInput) {
  const dealsAt = (spot: Spot) => (cards.size > 0 ? (discounts.summary(spot)?.deals ?? []) : []);

  /** What the place's own menu charges for an app line, and where that menu is on this site. */
  const ownPrice = ({ product, vendor }: ProductHit): { price: number; href: string } | null => {
    const menu = own.get(vendor.id);
    const price = ownPriceOf(menu?.prices, product);
    return menu && price != null ? { price, href: menu.href } : null;
  };
  const pay = (hit: ProductHit): number => {
    const line = { price: hit.product.price ?? 0, ownPrice: ownPrice(hit)?.price ?? null, originalPrice: hit.product.originalPrice };
    return payPrice(line, cardPrice(line, dealsAt(hit.vendor), cards, weekday));
  };
  /** Dollar menus have no card price: the limits of the discounts are in pesos. */
  const payAtPlace = ({ product, place }: PlaceProductHit): number =>
    place && product.currency !== 'USD' ? payPrice(product, cardPrice(product, dealsAt(place), cards, weekday)) : product.price;
  const off = (hit: ProductHit): number => {
    const list = Math.max(hit.product.originalPrice ?? 0, hit.product.price ?? 0);
    return list > 0 ? 1 - pay(hit) / list : 0;
  };

  /** By what each line costs, for the orders that read a price (by the piece for the unit ones); ties and the other orders stay as they came. */
  const rank = (hits: readonly ProductHit[], sort: ProductSort): ProductHit[] => {
    const byUnit = sort === 'unit_price_asc' || sort === 'unit_price_desc';
    const value = PRICE_SORTS.has(sort)
      ? (hit: ProductHit) => pay(hit) / (byUnit && hit.product.units && hit.product.units > 1 ? hit.product.units : 1)
      : sort === 'discount' && cards.size > 0
        ? off
        : null;
    if (!value) return [...hits];
    const sign = sort.endsWith('_asc') ? 1 : -1;
    return hits
      .map((hit, index) => ({ hit, index, value: value(hit) }))
      .sort((a, b) => sign * (a.value - b.value) || a.index - b.index)
      .map(({ hit }) => hit);
  };

  return {
    ownPrice,
    pay,
    rank,
    inRange: (hit: ProductHit, range: Range) => within(pay(hit), range),
    placeInRange: (hit: PlaceProductHit, range: Range) => within(payAtPlace(hit), range),
    /** Pesos before dollars, as the catalog orders own menus. */
    placeOrder: (a: PlaceProductHit, b: PlaceProductHit) => Number(a.product.currency === 'USD') - Number(b.product.currency === 'USD') || payAtPlace(a) - payAtPlace(b),
    /** The list price to ask the catalog for, so that no line whose card price fits in `max` is left out. */
    askUpTo: (max: number | undefined): number | undefined => {
      const pct = max && cards.size > 0 ? Math.min(90, bestPct(discounts.deals(), cards, weekday)) : 0;
      return max && pct > 0 ? Math.ceil(max / (1 - pct / 100)) : max;
    },
    /** Whether the visitor's cards have a discount there, or any card while they chose none. */
    hasDiscount: (spot: Spot): boolean => (cards.size > 0 ? myDeals(dealsAt(spot), cards).length > 0 : discounts.summary(spot) != null),
  };
}
