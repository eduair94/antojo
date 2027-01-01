import 'server-only';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { matchesCuisine, matchesKinds } from '../dish-filter';
import { wordFrequency } from '../dish-query';
import { fitsDiets } from '../diet-fit';
import { closestDishes, indexDishWords, type DishWords } from '../near-dishes';
import { buildVocabulary, correctQuery, withoutCount, type Vocabulary } from '../spelling';
import { otherSpellings, sameButPlural } from '../spelling-groups';
import { photoId, photoWords, type PhotoInsight } from '../photo-insight';
import { normalize, productKey, slugify } from '../text';
import { asksOf, type DietAsks } from './diet-asks';
import { lineDiets, type LineDiets, type MenuWords } from './diets';
import { emptyLines, isPriceHeld, labelOfLine, type LineRef, type Lines } from './line-labels';
import {
  DRINK_CATEGORIES,
  hasPage,
  NON_DISH_CATEGORIES,
  makersOf,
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

let dietAsksCache: DietAsks | null = null;
/** Lines read before, by their words: every page of a dish reads hundreds of the same ones, at up to 0.3 ms each. Emptied when full. */
const lineDietsCache = new Map<string, LineDiets>();
const LINES_KEPT = 20_000;

/** The diets a menu line states, and the ones it may be of without saying so (data/taxonomy/diet-asks.json, written by scripts/taxonomy/diet-asks.ts). */
export function dietsOfLine(line: MenuWords & { image?: string | null }): LineDiets {
  const photo = photoWords(photoInsight(line.image));
  const words = `${line.name}\n${line.section ?? ''}\n${line.description ?? ''}\n${photo ?? ''}`;
  const known = lineDietsCache.get(words);
  if (known) return known;
  dietAsksCache ??= load<DietAsks>('diet-asks.json', {});
  const ask = asksOf({ ...line, photo }, dietAsksCache, classify(line)?.dish);
  const diets = ask.length > 0 ? { ...lineDiets(line), ask } : lineDiets(line);
  if (lineDietsCache.size >= LINES_KEPT) lineDietsCache.clear();
  lineDietsCache.set(words, diets);
  return diets;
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

let linesCache: Lines | null = null;

/** What a line is where its name alone does not say it (data/taxonomy/lines.json, lib/taxonomy/line-labels.ts). */
function lines(): Lines {
  linesCache ??= { ...emptyLines(), ...load<Partial<Lines>>('lines.json', {}) };
  return linesCache;
}

/** The label of a line that is something else than its name says, by its menu section or its place. */
export const ownLabel = (line: LineRef): Classification | undefined => labelOfLine(lines(), line);

/** True for a price somebody reported and the review found wrong, while the line still says it: it is not compared with others. */
export const isHeld = (line: LineRef, price: number | null): boolean => isPriceHeld(lines(), line, price);

/** Classification of a menu line, if the classifier has seen its name. */
export function classify(line: LineRef): Classification | undefined {
  return ownLabel(line) ?? names()[productKey(line.name)];
}

/** The canonical dish a menu line belongs to. */
export function dishOfProduct(line: LineRef): DishEntry | undefined {
  const own = ownLabel(line);
  if (own) return own.dish ? taxonomyDish(slugify(own.dish)) : undefined;
  if (!byKeyCache) {
    byKeyCache = new Map();
    for (const dish of taxonomyDishes()) for (const key of dish.names) byKeyCache.set(key, dish);
  }
  return byKeyCache.get(productKey(line.name));
}

/** The same for the lines of one place, whose ids a menu does not repeat on each line (`placeSellers`, or a branch's own). */
export const dishOfSeller =
  (sellers: readonly string[]) =>
  ({ name, section }: LineRef): DishEntry | undefined =>
    dishOfProduct({ name, section, sellers });

/** False for add-ons, drinks, groceries and non-food rows ("Agregá huevo frito", "Bolsa"). Unknown names pass. */
export function isDishProduct(line: LineRef): boolean {
  const label = classify(line);
  return !label || (label.dish !== null && !NON_DISH_CATEGORIES.has(label.category));
}

/** True for a row the classifier named as a drink ("Coca-Cola 600 ml", "Cerveza Patricia"). */
export function isDrinkProduct(line: LineRef): boolean {
  const label = classify(line);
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
  /** Diets its menu lines state or may be of: all of them. */
  diets?: readonly DietSlug[];
  /** Places known to make it, with a price or without one. */
  minVendors?: number;
}

let menuWordsCache: Set<string> | null = null;

/** Whether some menu writes a word, in singular or plural. */
function onSomeMenu(word: string): boolean {
  menuWordsCache ??= new Set(taxonomyDishes().flatMap((dish) => dish.names.flatMap((key) => key.split(' '))));
  return menuWordsCache.has(word) || menuWordsCache.has(`${word}s`);
}

/** A dish's names as `findDishes` reads them, worked out once: the index has thousands and /buscar goes through it on every visit. */
const spelledNames = new WeakMap<DishEntry, { name: string; all: string }>();
function namesOf(dish: DishEntry): { name: string; all: string } {
  let names = spelledNames.get(dish);
  if (!names) {
    const name = normalize(dish.name);
    spelledNames.set(dish, (names = { name, all: [name, ...dish.names].join('\n') }));
  }
  return names;
}

/** Dishes of the index matching a filter, most places first (rarest first when asking for rare ones). */
export function findDishes(filter: DishFilter, limit = 48): DishEntry[] {
  const needle = filter.q ? normalize(filter.q) : null;
  // "burek" also finds the börek written "bureca" (lib/spelling-groups.ts).
  const needles = needle ? [needle, ...otherSpellings(needle, onSomeMenu)] : [];
  const diets = filter.diets ?? [];
  const matches = taxonomyDishes().filter(
    (dish) =>
      (!filter.kind || (filter.kind === 'bebidas') === Boolean(dish.drinkType)) &&
      matchesKinds(dish, filter.categories ?? [], filter.drinkTypes ?? []) &&
      matchesCuisine(dish.cuisine, filter.cuisines ?? []) &&
      (filter.minRarity == null || dish.rarity >= filter.minRarity) &&
      fitsDiets(dish, diets) &&
      makersOf(dish) >= (filter.minVendors ?? 1) &&
      (!needle || needles.some((word) => namesOf(dish).all.includes(word))),
  );
  if (needle) {
    // Names that start with the query first ("ramen" before "ensalada con fideos de ramen"), then with another of its spellings.
    const starts = (dish: DishEntry) => {
      const { name } = namesOf(dish);
      if (name.startsWith(needle)) return 0;
      return needles.some((word) => name.startsWith(word)) ? 1 : 2;
    };
    matches.sort((a, b) => starts(a) - starts(b) || placesOf(b) - placesOf(a));
  } else if (filter.minRarity != null && filter.minRarity >= 2) {
    matches.sort((a, b) => b.rarity - a.rarity || placesOf(b) - placesOf(a));
  } else {
    matches.sort((a, b) => placesOf(b) - placesOf(a));
  }
  // What the menus state goes before what is worth asking.
  if (diets.length > 0) {
    const stated = (dish: DishEntry) => diets.every((diet) => dish.diets.includes(diet));
    matches.sort((a, b) => Number(stated(b)) - Number(stated(a)));
  }
  return matches.slice(0, limit);
}

/** Below this many places, a dish may carry the name of the one that made it up: the "Sándwich Facal" of Bar Facal. */
const COMMON_PLACES = 5;

/** The dishes several places sell with these words, whatever filter is on: a search that is one of them names no restaurant (lib/search-named.ts). */
export function commonDishNames(q: string): string[] {
  return findDishes({ q, minVendors: COMMON_PLACES }, 400).map(({ name }) => name);
}

/** The other spellings of a search that some menu uses: each one is a catalog search, so the rest are not worth asking. */
export function menuSpellings(q: string): string[] {
  const typed = normalize(q);
  return otherSpellings(typed, onSomeMenu).filter((other) => !sameButPlural(other, typed));
}

let vocabularyCache: Vocabulary | null = null;

/**
 * A corrected query for a search that found nothing ("chivto" → "chivito",
 * "100 sandwiches surtidos" → "sandwiches surtidos"), only when the correction names at least one dish of the index.
 */
export function spellingSuggestion(q: string): string | null {
  vocabularyCache ??= buildVocabulary(taxonomyDishes().map((dish) => ({ name: dish.name, weight: dish.vendors })));
  // "4 quesos" is a dish: a number that some dish has stays.
  const food = findDishes({ q }, 1).length > 0 ? normalize(q) : withoutCount(q);
  const corrected = correctQuery(food, vocabularyCache) ?? (food === normalize(q) ? null : food);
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
