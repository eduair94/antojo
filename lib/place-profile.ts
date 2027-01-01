/**
 * What a place's menu says about the place, for its page: how much it costs
 * to eat there, what it mostly sells, the dishes few others sell and how its
 * prices compare. Pure (the dish index comes in as `dishOf`), tested in
 * tests/place-profile.test.ts.
 */
import { dishPath, drinksPath } from './dish-path';
import { median } from './insights';
import type { MenuLine } from './menu';
import { CATEGORIES, DRINK_TYPES, hasPage, type DishEntry, type Rarity } from './taxonomy/schema';

type Line = Pick<MenuLine, 'id' | 'name' | 'section' | 'price' | 'currency'>;
type DishOf = (line: Pick<MenuLine, 'name' | 'section'>) => DishEntry | undefined;

/** Below this a price is an add-on or a placeholder ("$1, elegí gustos"), the same floor the dish index uses. */
const MIN_REAL_PRICE = 40;

const pesos = (line: Line): line is Line & { price: number } => line.price != null && line.price >= MIN_REAL_PRICE && line.currency !== 'USD';

export interface MenuNumbers {
  items: number;
  min: number;
  median: number;
  max: number;
}

/** The menu in numbers, or null when it has too few peso prices to say anything. */
export function menuNumbers(lines: readonly Line[]): MenuNumbers | null {
  const prices = lines.filter(pesos).map((line) => line.price);
  if (prices.length < 3) return null;
  return { items: lines.length, min: Math.min(...prices), median: median(prices)!, max: Math.max(...prices) };
}

export interface MenuKind {
  label: string;
  href: string;
  items: number;
}

/** The kinds of food and drink the menu has most of, each with its page. */
export function menuKinds(lines: readonly Line[], dishOf: DishOf, limit = 6): MenuKind[] {
  const kinds = new Map<string, MenuKind>();
  for (const line of lines) {
    const dish = dishOf(line);
    if (!dish) continue;
    const kind = dish.drinkType
      ? { label: DRINK_TYPES[dish.drinkType], href: drinksPath(dish.drinkType) }
      : { label: CATEGORIES[dish.category], href: `/categoria/${dish.category}` };
    const known = kinds.get(kind.href);
    if (known) known.items++;
    else kinds.set(kind.href, { ...kind, items: 1 });
  }
  return [...kinds.values()]
    .filter((kind) => kind.items >= 2)
    .sort((a, b) => b.items - a.items)
    .slice(0, limit);
}

export interface SignatureDish {
  /** As the place writes it. */
  name: string;
  price: number | null;
  currency: 'UYU' | 'USD';
  href: string;
  rarity: Rarity;
  /** Places in the country that sell the dish, this one included. */
  places: number;
}

/** The dishes of the menu few places in Uruguay sell, rarest first, each dish once. */
export function signatureDishes(lines: readonly Line[], dishOf: DishOf, limit = 6): SignatureDish[] {
  const dishes = new Map<string, SignatureDish>();
  for (const line of lines) {
    const dish = dishOf(line);
    if (!dish || dish.rarity < 2 || !hasPage(dish) || dishes.has(dish.slug)) continue;
    dishes.set(dish.slug, {
      name: line.name,
      price: line.price,
      currency: line.currency === 'USD' ? 'USD' : 'UYU',
      href: dishPath(dish),
      rarity: dish.rarity,
      // The place itself sells it, whatever the last index counted.
      places: Math.max(1, dish.vendors),
    });
  }
  return [...dishes.values()].sort((a, b) => b.rarity - a.rarity || a.places - b.places).slice(0, limit);
}

/** Places a dish needs for its median to be a usual price. */
const MIN_PLACES = 10;
/** Dishes a menu needs in common with other places for the comparison to say something. */
const MIN_COMPARED = 8;
/** Within 5 % of the usual price is the same price. */
const SAME = 0.05;
/** Outside this range the line is another size or product (a slice, a whole cake), not a cheap or dear one. */
const COMPARABLE = { min: 0.4, max: 2.5 } as const;

export interface PriceStanding {
  compared: number;
  below: number;
  same: number;
  above: number;
}

/** How the menu's prices stand against the usual price in Uruguay of the same dishes; null when too few can be compared. */
export function priceStanding(lines: readonly Line[], dishOf: DishOf): PriceStanding | null {
  const standing: PriceStanding = { compared: 0, below: 0, same: 0, above: 0 };
  for (const line of lines) {
    if (!pesos(line)) continue;
    const dish = dishOf(line);
    if (!dish?.median || dish.vendors < MIN_PLACES) continue;
    const ratio = line.price / dish.median;
    if (ratio < COMPARABLE.min || ratio > COMPARABLE.max) continue;
    standing.compared++;
    if (ratio < 1 - SAME) standing.below++;
    else if (ratio > 1 + SAME) standing.above++;
    else standing.same++;
  }
  return standing.compared >= MIN_COMPARED ? standing : null;
}
