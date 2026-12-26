import 'server-only';
import type { ExplorerDish } from './dish-filter';
import { CURATED, curatedDish, dishImage, type CuratedDish } from './dishes';
import { dishQueries } from './dish-query';
import { isBreadOrDough, lineMatchesRule, type DishRule, type MenuLine } from './dish-rule';
import { photoContradicts } from './photo-insight';
import { catalogWordFrequency, dishRedirect, isDishProduct, photoInsight, taxonomyDish, taxonomyDishes } from './taxonomy';
import { hasPage, isDrinkCategory, type CategorySlug, type CuisineSlug, type DietSlug, type DishEntry, type DrinkTypeSlug, type Rarity } from './taxonomy/schema';
import { productKey } from './text';

/**
 * One dish page, whichever source it comes from: a curated dish (hand-written
 * query, painted illustration) enriched with its taxonomy entry when there is
 * one, or a dish found by the classifier. Drinks use the same shape and pages
 * of their own (/bebida/[slug]); `drinkType` tells them apart.
 */
export interface Dish {
  slug: string;
  name: string;
  /** Name search for links to /buscar and city statistics: the first of `queries`. */
  query: string;
  /**
   * Name searches that together find the dish's rows (see dishQueries).
   * Curated dishes have their one hand-written query.
   */
  queries: string[];
  summary: string;
  category: CategorySlug;
  cuisine: CuisineSlug;
  rarity: Rarity;
  diets: DietSlug[];
  /** AI-painted reference image (curated dishes only). */
  illustration: string | null;
  /** Real photos published by places that sell it. */
  photos: string[];
  /** Nationwide numbers from the last taxonomy build; live numbers come from the catalog. */
  vendors: number;
  /** How many of `vendors` sell it on PedidosYa; the rest only list it on their own menu. */
  appVendors: number;
  /** Somebody delivers it; false: every place is pickup only; null: no source says (own menus). */
  delivers: boolean | null;
  min: number | null;
  median: number | null;
  curated: boolean;
  /** Product keys of this dish; null keeps every real dish the name search returns. */
  keys: ReadonlySet<string> | null;
  /** Words that drop look-alikes from the name search. */
  exclude: string[];
  /** What a line must be to count (curated dishes whose query word other food shares); null keeps every real dish. */
  rule: DishRule | null;
  /** Ranked by price per piece (empanadas, medialunas, alfajores). */
  byUnit: boolean;
  /** Kind of drink; null for a dish. */
  drinkType: DrinkTypeSlug | null;
}

/**
 * A classifier dish gets a page when at least two places sell it, or when it
 * is rare: a dish only one place in the country makes is the most
 * interesting thing the directory can show.
 */
export { hasPage };

function fromCurated(curated: CuratedDish, entry: DishEntry | undefined): Dish {
  return {
    slug: curated.slug,
    name: curated.name,
    query: curated.query,
    queries: [curated.query],
    summary: curated.summary,
    category: curated.category,
    cuisine: curated.cuisine,
    rarity: entry?.rarity ?? 0,
    diets: entry?.diets ?? [],
    illustration: dishImage(curated.slug),
    photos: entry?.photos ?? [],
    vendors: entry?.vendors ?? 0,
    appVendors: entry?.appVendors ?? 0,
    delivers: entry?.delivers ?? null,
    min: entry?.min ?? null,
    median: entry?.median ?? null,
    curated: true,
    keys: null,
    exclude: curated.exclude ?? [],
    rule: curated.only ?? null,
    byUnit: curated.byUnit ?? false,
    drinkType: null,
  };
}

function fromEntry(entry: DishEntry): Dish {
  const queries = dishQueries(entry.names, catalogWordFrequency(), entry.query);
  return {
    slug: entry.slug,
    name: entry.name,
    query: queries[0],
    queries,
    summary: entry.summary,
    category: entry.category,
    cuisine: entry.cuisine,
    rarity: entry.rarity,
    diets: entry.diets,
    illustration: null,
    photos: entry.photos,
    vendors: entry.vendors,
    appVendors: entry.appVendors,
    delivers: entry.delivers,
    min: entry.min,
    median: entry.median,
    curated: false,
    keys: new Set(entry.names),
    exclude: [],
    rule: null,
    byUnit: false,
    drinkType: entry.drinkType ?? null,
  };
}

export function isDrink(dish: Pick<Dish, 'drinkType'>): boolean {
  return dish.drinkType !== null;
}

/** A dish page (/plato/[slug]); drinks answer only through getDrink. */
export function getDish(slug: string): Dish | undefined {
  const curated = curatedDish(slug);
  if (curated) return fromCurated(curated, taxonomyDish(slug));
  const entry = taxonomyDish(slug);
  return entry && !entry.drinkType && hasPage(entry) ? fromEntry(entry) : undefined;
}

/** A drink page (/bebida/[slug]): same rule as dishes, two places or a rare drink. */
export function getDrink(slug: string): Dish | undefined {
  const entry = taxonomyDish(slug);
  return entry?.drinkType && hasPage(entry) ? fromEntry(entry) : undefined;
}

/** Where an old dish page now lives (answer with a 301), if it moved: another dish page (keeping the zone), or its category. */
export function movedDishPath(slug: string, zone?: string): string | undefined {
  const { dish, category } = dishRedirect(slug);
  if (dish && getDish(dish)) return zone ? `/plato/${dish}/${zone}` : `/plato/${dish}`;
  // A drink merged into another drink (drinks have no zone pages).
  if (dish && getDrink(dish)) return `/bebida/${dish}`;
  if (!category) return undefined;
  return isDrinkCategory(category as CategorySlug) ? '/bebidas' : `/categoria/${category}`;
}

/** Converts index entries (search, category and exotic listings) into dishes. */
export function toDishes(entries: DishEntry[]): Dish[] {
  return entries.map((entry) => {
    const curated = curatedDish(entry.slug);
    return curated ? fromCurated(curated, entry) : fromEntry(entry);
  });
}

export function curatedDishes(): Dish[] {
  return CURATED.map((curated) => fromCurated(curated, taxonomyDish(curated.slug)));
}

/** Every dish with a page: the curated ones, then the classifier's with enough places. Drinks are apart (allDrinkPages). */
let pagesCache: Dish[] | null = null;
export function allDishPages(): Dish[] {
  if (!pagesCache) {
    const curatedSlugs = new Set(CURATED.map((dish) => dish.slug));
    pagesCache = [
      ...curatedDishes(),
      ...taxonomyDishes()
        .filter((entry) => !entry.drinkType && !curatedSlugs.has(entry.slug) && hasPage(entry))
        .map(fromEntry),
    ];
  }
  return pagesCache;
}

/** Every drink with a page. */
let drinksCache: Dish[] | null = null;
export function allDrinkPages(): Dish[] {
  drinksCache ??= taxonomyDishes()
    .filter((entry) => entry.drinkType && hasPage(entry))
    .map(fromEntry);
  return drinksCache;
}

/**
 * True when a menu line is this dish: one of its product names (taxonomy
 * dishes), or a real dish that meets the dish's rule when it has one (curated
 * dishes: "roll" keeps sushi rolls, not cheese rolls; a bun for burgers is not
 * a burger). Either way, not when
 * its photo plainly shows another dish ("Pizzeta cheddar + tiramisú" is a
 * pizza, whatever its name says).
 */
export function productIsDish(dish: Dish, line: MenuLine): boolean {
  const byText = dish.keys ? dish.keys.has(productKey(line.name)) : isDishProduct(line.name) && !isBreadOrDough(line.name) && (!dish.rule || lineMatchesRule(dish.rule, line));
  return byText && !photoContradicts(photoInsight(line.image), dish.name);
}

/** "Chivitos" and "Chivito" are one word: the catalog's search reads a plural in -s as its singular. */
export const singular = (word: string) => word.replace(/s$/, '');

/** Product keys of the taxonomy's dishes by type of food and first word of their name. */
let kindsCache: Map<string, string[]> | null = null;
function keysOfKind(category: CategorySlug, word: string): string[] {
  if (!kindsCache) {
    kindsCache = new Map();
    for (const entry of taxonomyDishes()) {
      const kind = `${entry.category} ${singular(productKey(entry.name).split(' ')[0])}`;
      const keys = kindsCache.get(kind);
      if (keys) keys.push(...entry.names);
      else kindsCache.set(kind, [...entry.names]);
    }
  }
  return kindsCache.get(`${category} ${word}`) ?? [];
}

/**
 * The dish with every kind of it: "Chivito" also counts what the taxonomy
 * files as "Chivito canadiense" or "Chivito al pan". Only for a classifier
 * dish named with one word, and only dishes of the same type of food whose
 * name starts with it: an "Empanada de chivito" is an empanada, a "Torta
 * frita" is not a cake. Any other dish comes back as it is.
 */
export function withKinds(dish: Dish): Dish {
  const word = singular(productKey(dish.name));
  if (!dish.keys || word.includes(' ')) return dish;
  return { ...dish, keys: new Set([...dish.keys, ...keysOfKind(dish.category, word)]) };
}

/** Same category (or kind of drink) first, then same cuisine; most places first. Dishes relate to dishes, drinks to drinks. */
export function relatedDishes(dish: Dish, limit = 8): Dish[] {
  const pool = (isDrink(dish) ? allDrinkPages() : allDishPages()).filter((other) => other.slug !== dish.slug);
  const sameKind = (other: Dish) => (isDrink(dish) ? other.drinkType === dish.drinkType : other.category === dish.category);
  const score = (other: Dish) => (sameKind(other) ? 2 : 0) + (other.cuisine === dish.cuisine && dish.cuisine !== 'internacional' ? 1 : 0);
  return pool
    .filter((other) => score(other) > 0)
    .sort((a, b) => score(b) - score(a) || b.vendors - a.vendors)
    .slice(0, limit);
}

/** Dish pages of a category or cuisine, most places first (curated ones break ties). */
/** The plain fields a filtered list needs in the browser (a Dish holds a Set, which cannot cross to the client). */
export function toExplorer(dish: Dish): ExplorerDish {
  return {
    slug: dish.slug,
    name: dish.name,
    category: dish.category,
    cuisine: dish.cuisine,
    rarity: dish.rarity,
    diets: dish.diets,
    vendors: dish.vendors,
    appVendors: dish.appVendors,
    delivers: dish.delivers,
    median: dish.median,
    illustration: dish.illustration,
    photos: dish.photos.slice(0, 1),
    drinkType: dish.drinkType,
  };
}

/** Pages passing a test, most places first: dishes by default, drinks, or both. */
export function dishesWhere(test: (dish: Dish) => boolean, kind: 'platos' | 'bebidas' | 'todo' = 'platos'): Dish[] {
  const pool = kind === 'platos' ? allDishPages() : kind === 'bebidas' ? allDrinkPages() : [...allDishPages(), ...allDrinkPages()];
  return pool.filter(test).sort((a, b) => b.vendors - a.vendors || Number(b.curated) - Number(a.curated));
}

/**
 * Rare dishes for a showcase: rarest first, with photos, at most one per
 * main word, so eight cards are not eight ways of cooking octopus.
 */
export function showcaseRare(limit = 8): Dish[] {
  const used = new Set<string>();
  const picked: Dish[] = [];
  const pool = allDishPages()
    .filter((dish) => dish.rarity >= 2)
    .sort((a, b) => b.rarity - a.rarity || Number(b.photos.length > 0) - Number(a.photos.length > 0) || b.vendors - a.vendors);
  for (const dish of pool) {
    // "Sashimi de pulpo" after "Pulpo" repeats the ingredient: one card per main word.
    const words = dish.slug.split('-').filter((word) => word.length >= 4);
    if (words.some((word) => used.has(word))) continue;
    for (const word of words) used.add(word);
    picked.push(dish);
    if (picked.length >= limit) break;
  }
  return picked;
}

/** How many dish pages each category or cuisine has, most first. */
export function countPagesBy<K extends 'category' | 'cuisine'>(field: K): [Dish[K], number][] {
  const counts = new Map<Dish[K], number>();
  for (const dish of allDishPages()) counts.set(dish[field], (counts.get(dish[field]) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}
