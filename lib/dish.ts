import 'server-only';
import type { ExplorerDish } from './dish-filter';
import { CURATED, curatedDish, dishImage, type CuratedDish } from './dishes';
import { dishQueries, familyQueries } from './dish-query';
import { isBreadOrDough, lineMatchesRule, type DishRule, type MenuLine } from './dish-rule';
import { photoContradicts } from './photo-insight';
import { searchHref } from './search';
import { catalogWordFrequency, dishRedirect, isDishProduct, ownLabel, photoInsight, taxonomyDish, taxonomyDishes } from './taxonomy';
import {
  hasPage,
  isDrinkCategory,
  UNINDEXED_CATEGORIES,
  type CategorySlug,
  type CuisineSlug,
  type DietSlug,
  type DishEntry,
  type DrinkTypeSlug,
  type Rarity,
} from './taxonomy/schema';
import { productKey, slugify } from './text';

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
  /** Diets most of its lines may be of without saying so: shown with "Preguntar" where a list is filtered by diet. */
  ask?: DietSlug[];
  /** AI-painted reference image (curated dishes only). */
  illustration: string | null;
  /** Real photos published by places that sell it. */
  photos: string[];
  /** Nationwide numbers from the last taxonomy build; live numbers come from the catalog. */
  vendors: number;
  /** Places that name it and price it nowhere, on top of `vendors`; absent when there are none. */
  unpriced?: number;
  /** How many of `vendors` sell it on PedidosYa; the rest only list it on their own menu. */
  appVendors: number;
  /** Somebody delivers it; false: every place is pickup only; null: no source says (own menus). */
  delivers: boolean | null;
  min: number | null;
  median: number | null;
  curated: boolean;
  /** Product keys of this dish; null keeps every real dish the name search returns. */
  keys: ReadonlySet<string> | null;
  /** Its entry of the index and those of its variants: what a line labelled by its menu section must be. */
  slugs: ReadonlySet<string>;
  /** Words that drop look-alikes from the name search. */
  exclude: string[];
  /** What a line must be to count (curated dishes whose query word other food shares); null keeps every real dish. */
  rule: DishRule | null;
  /** Ranked by price per piece (empanadas, medialunas, alfajores). */
  byUnit: boolean;
  /** Kind of drink; null for a dish. */
  drinkType: DrinkTypeSlug | null;
  /** The base dish this one is a variant of ("Empanadas") and what it is there ("Carne"); null when it stands alone or is the base. */
  family: { slug: string; name: string; variant: string } | null;
  /** How many of its variants have a page; 0 unless it is a base dish. */
  variants: number;
}

/**
 * A classifier dish gets a page when at least two places sell it, or when it
 * is rare: a dish only one place in the country makes is the most
 * interesting thing the directory can show.
 */
export { hasPage };

/** The dishes of the index by the base dish they are variants of, most places first. */
let variantsCache: Map<string, DishEntry[]> | null = null;
function variantEntries(slug: string): DishEntry[] {
  if (!variantsCache) {
    variantsCache = new Map();
    for (const entry of taxonomyDishes()) {
      if (!entry.family) continue;
      const known = variantsCache.get(entry.family);
      if (known) known.push(entry);
      else variantsCache.set(entry.family, [entry]);
    }
  }
  return variantsCache.get(slug) ?? [];
}

const dishName = (slug: string) => curatedDish(slug)?.name ?? taxonomyDish(slug)?.name ?? slug;
const entryHasPage = (entry: DishEntry) => hasPage(entry) || curatedDish(entry.slug) !== undefined;

/** Where a dish stands in its family, and its numbers: those of a base dish count every variant. */
function familyFields(slug: string, entry: DishEntry | undefined): Pick<Dish, 'family' | 'variants' | 'vendors' | 'unpriced' | 'appVendors' | 'delivers' | 'min' | 'median'> {
  const numbers = entry?.whole ?? entry;
  const base = entry?.family ? taxonomyDish(entry.family) : undefined;
  return {
    // A base dish only one place sells may have no page to go back to.
    family: entry?.family && entry.variant && base && entryHasPage(base) ? { slug: entry.family, name: dishName(entry.family), variant: entry.variant } : null,
    variants: variantEntries(slug).filter(entryHasPage).length,
    vendors: numbers?.vendors ?? 0,
    unpriced: numbers?.unpriced,
    appVendors: numbers?.appVendors ?? 0,
    delivers: numbers?.delivers ?? null,
    min: numbers?.min ?? null,
    median: numbers?.median ?? null,
  };
}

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
    ask: entry?.ask,
    illustration: dishImage(curated.slug),
    photos: entry?.photos ?? [],
    ...familyFields(curated.slug, entry),
    curated: true,
    keys: null,
    slugs: new Set([curated.slug]),
    exclude: curated.exclude ?? [],
    rule: curated.only ?? null,
    byUnit: curated.byUnit ?? false,
    drinkType: null,
  };
}

/** Worked out once per process: choosing the searches of a base dish reads thousands of names, and /buscar lists dishes on every visit. */
const madeOf = new WeakMap<DishEntry, Dish>();
function fromEntry(entry: DishEntry): Dish {
  let dish = madeOf.get(entry);
  if (!dish) madeOf.set(entry, (dish = makeDish(entry)));
  return dish;
}

function makeDish(entry: DishEntry): Dish {
  // The page of a base dish ("Milanesa") lists its variants too: "Milanesa napolitana" is one.
  const members = entry.whole ? [entry, ...variantEntries(entry.slug)] : [entry];
  // Also what it is called only under some menu sections ("New York" under "Rolls"): its rows must be found, though the name alone is no proof.
  const namesOf = (member: DishEntry) => [...member.names, ...(member.alsoNamed ?? [])];
  const names = members.flatMap(namesOf);
  // The index does not say how many places use each name: a dish's places are shared out among its names.
  const places = new Map(members.flatMap((member) => namesOf(member).map((name) => [name, member.vendors / namesOf(member).length] as const)));
  const queries = entry.whole ? familyQueries(places, catalogWordFrequency(), entry.query) : dishQueries(names, catalogWordFrequency(), entry.query);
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
    ask: entry.ask,
    illustration: null,
    photos: entry.photos,
    ...familyFields(entry.slug, entry),
    curated: false,
    keys: new Set(members.flatMap((member) => member.names)),
    slugs: new Set(members.map((member) => member.slug)),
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

/** Where a retired dish leads: its replacement, a public category, or the original menu search. */
export function movedDishPath(slug: string, zone?: string): string | undefined {
  const { dish, category } = dishRedirect(slug);
  if (dish && getDish(dish)) return zone ? `/plato/${dish}/${zone}` : `/plato/${dish}`;
  // A drink merged into another drink (drinks have no zone pages).
  if (dish && getDrink(dish)) return `/bebida/${dish}`;
  if (!category) return undefined;
  if (UNINDEXED_CATEGORIES.has(category as CategorySlug)) return searchHref({ q: slug.replaceAll('-', ' '), zona: zone });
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
 * True when a menu line is this dish: by its own label when its menu section
 * or its place has one (lib/taxonomy/line-labels.ts), else one of its product names (taxonomy
 * dishes), or a real dish that meets the dish's rule when it has one (curated
 * dishes: "roll" keeps sushi rolls, not cheese rolls; a bun for burgers is not
 * a burger). Either way, not when
 * its photo plainly shows another dish ("Pizzeta cheddar + tiramisú" is a
 * pizza, whatever its name says).
 */
export function productIsDish(dish: Dish, line: MenuLine): boolean {
  return isByText(dish, line) && !photoContradicts(photoInsight(line.image), dish.name);
}

function isByText(dish: Dish, line: MenuLine): boolean {
  const own = ownLabel(line);
  if (own && dish.keys) return own.dish !== null && dish.slugs.has(slugify(own.dish));
  if (dish.keys) return dish.keys.has(productKey(line.name));
  if (own && own.category !== dish.category) return false;
  return isDishProduct(line) && !isBreadOrDough(line.name) && (!dish.rule || lineMatchesRule(dish.rule, line));
}

/** "Chivitos" and "Chivito" are one word: the catalog's search reads a plural in -s as its singular. */
export const singular = (word: string) => word.replace(/s$/, '');

/** The taxonomy's dishes by type of food and first word of their name. */
let kindsCache: Map<string, DishEntry[]> | null = null;
function entriesOfKind(category: CategorySlug, word: string): DishEntry[] {
  if (!kindsCache) {
    kindsCache = new Map();
    for (const entry of taxonomyDishes()) {
      const kind = `${entry.category} ${singular(productKey(entry.name).split(' ')[0])}`;
      const known = kindsCache.get(kind);
      if (known) known.push(entry);
      else kindsCache.set(kind, [entry]);
    }
  }
  return kindsCache.get(`${category} ${word}`) ?? [];
}

/**
 * The dish with every kind of it, for the map, which casts a wider net than
 * the dish's page: besides its variants, whatever of the same type of food has
 * a name that starts with its own. Drinks have no families, so this is how
 * "Agua" shows who sells "Agua con gas"; and "Bife" shows "Bife de chorizo", a
 * base dish of its own. Only for a classifier dish named with one word: an
 * "Empanada de chivito" is an empanada. Any other dish comes back as it is.
 */
export function withKinds(dish: Dish): Dish {
  const word = singular(productKey(dish.name));
  if (!dish.keys || word.includes(' ')) return dish;
  const kinds = entriesOfKind(dish.category, word);
  return { ...dish, keys: new Set([...dish.keys, ...kinds.flatMap((entry) => entry.names)]), slugs: new Set([...dish.slugs, ...kinds.map((entry) => entry.slug)]) };
}

export interface Variant {
  slug: string;
  /** "Jamón y queso". */
  label: string;
  vendors: number;
  median: number | null;
}

/** The variants of a base dish that have a page, or the other variants of a variant's family; most places first. */
export function variantsOf(dish: Pick<Dish, 'slug' | 'family'>): Variant[] {
  return variantEntries(dish.family?.slug ?? dish.slug)
    .filter((entry) => entry.slug !== dish.slug && entryHasPage(entry))
    .map(({ slug, variant, vendors, median }) => ({ slug, label: variant!, vendors, median }));
}

/**
 * Same category (or kind of drink) first, then same cuisine; most places
 * first. Dishes relate to dishes, drinks to drinks. Its own family is left
 * out (the page lists it apart, variantsOf), and other families come as their
 * base dish: "Ramen", not also "Ramen de pollo".
 */
export function relatedDishes(dish: Dish, limit = 8): Dish[] {
  const base = dish.family?.slug ?? dish.slug;
  const pool = (isDrink(dish) ? allDrinkPages() : allDishPages()).filter((other) => other.slug !== dish.slug && other.slug !== base && !other.family);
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
    ask: dish.ask,
    vendors: dish.vendors,
    unpriced: dish.unpriced,
    appVendors: dish.appVendors,
    delivers: dish.delivers,
    median: dish.median,
    illustration: dish.illustration,
    photos: dish.photos.slice(0, 1),
    drinkType: dish.drinkType,
    variants: dish.variants,
  };
}

/** Pages passing a test, most places first: dishes by default, drinks, or both. */
export function dishesWhere(test: (dish: Dish) => boolean, kind: 'platos' | 'bebidas' | 'todo' = 'platos'): Dish[] {
  const pool = kind === 'platos' ? allDishPages() : kind === 'bebidas' ? allDrinkPages() : [...allDishPages(), ...allDrinkPages()];
  return pool.filter(test).sort((a, b) => b.vendors - a.vendors || Number(b.curated) - Number(a.curated));
}

/** The photo that sells a dish best: a real one of that dish, sharp and appetizing; undefined when it has none. */
const goodPhoto = (dish: Dish): string | undefined => {
  const good = dish.photos.map((url) => ({ url, insight: photoInsight(url) })).filter(({ insight }) => insight?.kind === 'foto' && insight.matches && insight.appeal >= 4);
  return good.sort((a, b) => b.insight!.appeal - a.insight!.appeal)[0]?.url;
};

/** Rare dishes worth a showcase: with a price and a photo that makes you want them, which goes first. lib/rare-rail.ts picks among them. */
let rareCache: ExplorerDish[] | null = null;
export function rareDishes(): ExplorerDish[] {
  rareCache ??= allDishPages().flatMap((dish) => {
    if (dish.rarity < 2 || dish.vendors === 0 || dish.median == null) return [];
    const photo = goodPhoto(dish);
    return photo || dish.illustration ? [{ ...toExplorer(dish), photos: photo ? [photo] : [] }] : [];
  });
  return rareCache;
}

/** How many dish pages each category or cuisine has, most first. */
export function countPagesBy<K extends 'category' | 'cuisine'>(field: K): [Dish[K], number][] {
  const counts = new Map<Dish[K], number>();
  for (const dish of allDishPages()) counts.set(dish[field], (counts.get(dish[field]) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}
