import 'server-only';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { matchesCuisine, matchesKinds } from '../dish-filter';
import { wordFrequency } from '../dish-query';
import { closestDishes, indexDishWords, type DishWords } from '../near-dishes';
import { buildVocabulary, correctQuery, type Vocabulary } from '../spelling';
import { photoId, type PhotoInsight } from '../photo-insight';
import { normalize, productKey } from '../text';
import {
  DRINK_CATEGORIES,
  hasPage,
  NON_DISH_CATEGORIES,
  placesOf,
  type CategorySlug,
  type Classification,
  type CuisineSlug,
  type DietSlug,
  type DishEntry,
  type DishRedirects,
  type DrinkTypeSlug,
  type Rarity,
} from './schema';

/**
 * The dish taxonomy built by scripts/taxonomy (Claude Haiku labels every
 * product name of the catalog). Read once per server instance from
 * data/taxonomy/*.json, which next.config.ts ships with every route.
 */

const DIR = join(process.cwd(), 'data', 'taxonomy');

function load<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(readFileSync(join(DIR, file), 'utf8')) as T;
  } catch {
    return fallback;
  }
}

let dishesCache: DishEntry[] | null = null;
let namesCache: Record<string, Classification> | null = null;
let bySlugCache: Map<string, DishEntry> | null = null;
let byKeyCache: Map<string, DishEntry> | null = null;

export function taxonomyDishes(): DishEntry[] {
  dishesCache ??= load<DishEntry[]>('dishes.json', []);
  return dishesCache;
}

function names(): Record<string, Classification> {
  namesCache ??= load<Record<string, Classification>>('names.json', {});
  return namesCache;
}

export function taxonomyDish(slug: string): DishEntry | undefined {
  bySlugCache ??= new Map(taxonomyDishes().map((dish) => [dish.slug, dish]));
  return bySlugCache.get(slug);
}

let photosCache: Record<string, PhotoInsight> | null = null;

/** What the photo model saw in a product photo (data/taxonomy/photos.json, written by scripts/taxonomy/photos.ts); undefined if not looked at yet. */
export function photoInsight(url: string | null | undefined): PhotoInsight | undefined {
  if (!url) return undefined;
  const id = photoId(url);
  if (!id) return undefined;
  photosCache ??= load<Record<string, PhotoInsight>>('photos.json', {});
  return photosCache[id];
}

let redirectsCache: DishRedirects | null = null;

/** Where an old dish slug went (data/taxonomy/redirects.json, written by scripts/taxonomy/build-index.ts). */
export function dishRedirect(slug: string): { dish?: string; category?: string } {
  redirectsCache ??= load<DishRedirects>('redirects.json', { dishes: {}, categories: {} });
  return { dish: redirectsCache.dishes?.[slug], category: redirectsCache.categories?.[slug] };
}

let frequencyCache: Map<string, number> | null = null;

/** In how many product names of the whole catalog each word appears (for dishQueries). */
export function catalogWordFrequency(): ReadonlyMap<string, number> {
  frequencyCache ??= wordFrequency(Object.keys(names()));
  return frequencyCache;
}

/** Classification of a product name, if the classifier has seen it. */
export function classify(productName: string): Classification | undefined {
  return names()[productKey(productName)];
}

/** The canonical dish a product name belongs to. */
export function dishOfProduct(productName: string): DishEntry | undefined {
  if (!byKeyCache) {
    byKeyCache = new Map();
    for (const dish of taxonomyDishes()) for (const key of dish.names) byKeyCache.set(key, dish);
  }
  return byKeyCache.get(productKey(productName));
}

/** False for add-ons, drinks, groceries and non-food rows ("Agregá huevo frito", "Bolsa"). Unknown names pass. */
export function isDishProduct(productName: string): boolean {
  const label = classify(productName);
  return !label || (label.dish !== null && !NON_DISH_CATEGORIES.has(label.category));
}

/** True for a row the classifier named as a drink ("Coca-Cola 600 ml", "Cerveza Patricia"). */
export function isDrinkProduct(productName: string): boolean {
  const label = classify(productName);
  return Boolean(label && label.dish !== null && DRINK_CATEGORIES.has(label.category));
}

export interface DishFilter {
  q?: string;
  /** Dishes only, drinks only, or both (the default). */
  kind?: 'platos' | 'bebidas';
  /** Types of food and kinds of drink: a dish of any of them (`matchesKinds`). */
  categories?: readonly CategorySlug[];
  drinkTypes?: readonly DrinkTypeSlug[];
  /** Cuisines: a dish of any of them. */
  cuisines?: readonly CuisineSlug[];
  minRarity?: Rarity;
  diet?: DietSlug;
  minVendors?: number;
}

/** Dishes of the index matching a filter, most places first (rarest first when asking for rare ones). */
export function findDishes(filter: DishFilter, limit = 48): DishEntry[] {
  const needle = filter.q ? normalize(filter.q) : null;
  const matches = taxonomyDishes().filter(
    (dish) =>
      (!filter.kind || (filter.kind === 'bebidas') === Boolean(dish.drinkType)) &&
      matchesKinds(dish, filter.categories ?? [], filter.drinkTypes ?? []) &&
      matchesCuisine(dish.cuisine, filter.cuisines ?? []) &&
      (filter.minRarity == null || dish.rarity >= filter.minRarity) &&
      (!filter.diet || dish.diets.includes(filter.diet)) &&
      placesOf(dish) >= (filter.minVendors ?? 1) &&
      (!needle || normalize(dish.name).includes(needle) || dish.names.some((key) => key.includes(needle))),
  );
  if (needle) {
    // Names that start with the query first ("ramen" before "ensalada con fideos de ramen").
    const starts = (dish: DishEntry) => (normalize(dish.name).startsWith(needle) ? 0 : 1);
    matches.sort((a, b) => starts(a) - starts(b) || placesOf(b) - placesOf(a));
  } else if (filter.minRarity != null && filter.minRarity >= 2) {
    matches.sort((a, b) => b.rarity - a.rarity || placesOf(b) - placesOf(a));
  } else {
    matches.sort((a, b) => placesOf(b) - placesOf(a));
  }
  return matches.slice(0, limit);
}

let vocabularyCache: Vocabulary | null = null;

/**
 * A corrected query for a search that found nothing ("chivto" → "chivito"),
 * only when the correction names at least one dish of the index.
 */
export function spellingSuggestion(q: string): string | null {
  vocabularyCache ??= buildVocabulary(taxonomyDishes().map((dish) => ({ name: dish.name, weight: dish.vendors })));
  const corrected = correctQuery(q, vocabularyCache);
  return corrected && findDishes({ q: corrected }, 1).length > 0 ? corrected : null;
}

let dishWordsCache: DishWords<DishEntry> | null = null;

/** The dishes with a page closest to a search that found nothing (lib/near-dishes.ts); empty when none is close. Typos are not corrected here: `spellingSuggestion` goes first, and a guess on a guess made "algo dulce" an aloo paratha. */
export function nearDishes(q: string, limit = 4): DishEntry[] {
  dishWordsCache ??= indexDishWords(
    taxonomyDishes()
      .filter((dish) => hasPage(dish))
      .map((dish) => ({ dish, name: dish.name, places: placesOf(dish) })),
  );
  return closestDishes(q, dishWordsCache, limit);
}
