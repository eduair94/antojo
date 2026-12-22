/**
 * Step 3: group the classified catalog into canonical dishes and write
 * data/taxonomy/dishes.json, the index the site reads. No model calls.
 *
 *   npx tsx scripts/taxonomy/build-index.ts
 */
import { writeFile } from 'node:fs/promises';
import { statedDiets } from '../../lib/taxonomy/diets';
import { drinkTypeOfEntry } from '../../lib/taxonomy/drinks';
import { UNINDEXED_CATEGORIES, hasPage, isDrinkCategory, type Classification, type DishEntry, type DishRedirects, type Rarity } from '../../lib/taxonomy/schema';
import { queryWords as words } from '../../lib/dish-query';
import { normalize, productKey, slugify } from '../../lib/text';
import {
  ALIASES_FILE,
  DISHES_FILE,
  NAMES_FILE,
  OVERRIDES_FILE,
  PRODUCTS_FILE,
  REDIRECTS_FILE,
  REVIEWS_FILE,
  SUMMARIES_FILE,
  readJson,
  stableJson,
  type DumpedProduct,
} from './common';
import { emptyReviews, redirectsFor, redirectsForMoves, refineNames, type Aliases, type DishVerdict, type Reviews } from './refine';

/** Prices under this are placeholders ("$1, elegí gustos"), not prices. */
const MIN_REAL_PRICE = 40;
const MAX_PHOTOS = 6;

function mode<T>(values: T[]): T {
  const counts = new Map<T, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

/**
 * Rarity is the model's judgement, capped by what the data shows: a dish many
 * places sell is not rare here, whatever it is called.
 */
function rarityFor(labels: Rarity[], vendors: number): Rarity {
  const judged = mode(labels);
  if (vendors >= 30) return Math.min(judged, 1) as Rarity;
  if (vendors >= 12) return Math.min(judged, 2) as Rarity;
  return judged;
}

/** "pulpon" belongs to "pulpo", "croquetas" to "croqueta": same word or a shared 4-letter start. */
function nameLike(word: string, nameWords: string[]): boolean {
  return nameWords.some((other) => other === word || (word.length >= 4 && other.length >= 4 && word.slice(0, 4) === other.slice(0, 4)));
}

/**
 * The catalog's name search requires every word of the query (in any order).
 * The best query is the dish-name words most member names share: broad
 * enough to find every way places write the dish, while the page keeps only
 * rows whose product key belongs to the dish.
 */
export function bestQuery(name: string, keys: Map<string, number>): string {
  const nameWords = words(normalize(name));
  let total = 0;
  const frequency = new Map<string, number>();
  for (const [key, uses] of keys) {
    total += uses;
    for (const word of words(key)) frequency.set(word, (frequency.get(word) ?? 0) + uses);
  }
  const ranked = [...frequency.entries()].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length);
  const named = ranked.filter(([word]) => nameLike(word, nameWords));
  const shared = named.filter(([, uses]) => uses >= total * 0.6).map(([word]) => word);
  if (shared.length > 0) return shared.slice(0, 3).join(' ');
  return named[0]?.[0] ?? ranked[0]?.[0] ?? normalize(name);
}

/** One place that delivers is enough; "no" needs every place to say so. */
function anyDelivers(products: DumpedProduct[]): boolean | null {
  if (products.some((product) => product.delivers)) return true;
  return products.every((product) => product.delivers === false) ? false : null;
}

/** Hand fixes for what the classifier got wrong, keyed by dish slug (data/taxonomy/overrides.json). */
export type Overrides = Record<string, Partial<Pick<DishEntry, 'name' | 'category' | 'cuisine' | 'rarity' | 'query' | 'summary' | 'drinkType'>>>;

/**
 * Groups products into dishes, and drinks into drink entries (with their kind
 * of drink, see lib/taxonomy/drinks.ts). `names` are the refined labels (see refine.ts);
 * `verdicts` are the review's label per dish slug, and `overrides` (hand fixes) win over everything.
 */
export function buildIndex(
  products: DumpedProduct[],
  names: Record<string, Classification>,
  summaries: Record<string, string>,
  overrides: Overrides = {},
  verdicts: Record<string, DishVerdict> = {},
): DishEntry[] {
  type Group = { products: DumpedProduct[]; labels: Classification[]; keys: Map<string, number> };
  const groups = new Map<string, Group>();
  for (const product of products) {
    const key = productKey(product.name);
    const label = names[key];
    if (!label?.dish || UNINDEXED_CATEGORIES.has(label.category)) continue;
    const slug = slugify(label.dish);
    if (!slug) continue;
    const group: Group = groups.get(slug) ?? { products: [], labels: [], keys: new Map() };
    group.products.push(product);
    group.labels.push(label);
    group.keys.set(key, (group.keys.get(key) ?? 0) + 1);
    groups.set(slug, group);
  }

  const dishes: DishEntry[] = [];
  for (const [slug, group] of groups) {
    const vendors = new Set(group.products.map((product) => product.vendorId));
    const prices = group.products.map((product) => product.price).filter((price): price is number => price != null && price >= MIN_REAL_PRICE);
    const cityCounts = new Map<string, number>();
    for (const product of group.products) if (product.city) cityCounts.set(product.city, (cityCounts.get(product.city) ?? 0) + 1);
    const photos: string[] = [];
    const photoVendors = new Set<string>();
    for (const product of group.products) {
      if (photos.length >= MAX_PHOTOS) break;
      if (!product.image || photoVendors.has(product.vendorId)) continue;
      photoVendors.add(product.vendorId);
      photos.push(product.image);
    }
    const keys = [...group.keys.entries()].sort((a, b) => b[1] - a[1]).map(([key]) => key);
    const fix = overrides[slug] ?? {};
    const verdict = verdicts[slug];
    const name = mode(group.labels.map((label) => label.dish!));
    const dietVotes = new Map<string, number>();
    for (const product of group.products) {
      for (const diet of statedDiets([product.name, product.section, product.description].filter(Boolean).join(' '))) dietVotes.set(diet, (dietVotes.get(diet) ?? 0) + 1);
    }

    const category = fix.category ?? verdict?.category ?? mode(group.labels.map((label) => label.category));
    dishes.push({
      slug,
      name,
      category,
      cuisine: verdict?.cuisine ?? mode(group.labels.map((label) => label.cuisine)),
      rarity: rarityFor(verdict ? [verdict.rarity] : group.labels.map((label) => label.rarity), vendors.size),
      diets: [...dietVotes.entries()].filter(([, votes]) => votes * 2 >= group.products.length).map(([diet]) => diet) as DishEntry['diets'],
      query: bestQuery(name, group.keys),
      summary: summaries[slug] ?? '',
      vendors: vendors.size,
      appVendors: new Set(group.products.filter((product) => !product.ownMenu).map((product) => product.vendorId)).size,
      delivers: anyDelivers(group.products),
      products: group.products.length,
      cities: [...cityCounts.entries()].sort((a, b) => b[1] - a[1]).map(([city]) => city),
      min: prices.length ? Math.min(...prices) : null,
      median: median(prices),
      photos,
      names: keys,
      ...(isDrinkCategory(category) ? { drinkType: verdict?.drinkType ?? drinkTypeOfEntry(fix.name ?? name, category, keys) } : {}),
      ...fix,
    });
  }
  return dishes.sort((a, b) => b.vendors - a.vendors || a.slug.localeCompare(b.slug));
}

export async function writeIndex(): Promise<DishEntry[]> {
  const products = readJson<DumpedProduct[]>(PRODUCTS_FILE, []);
  if (products.length === 0) throw new Error(`No products in ${PRODUCTS_FILE}: run catalog-dump first`);
  const aliases = readJson<Aliases>(ALIASES_FILE, {});
  const reviews = readJson<Reviews>(REVIEWS_FILE, emptyReviews());
  // names.json keeps the best current label of every name, so the site reads the same labels the index was built from.
  const names = refineNames(readJson(NAMES_FILE, {}), aliases, reviews);
  const dishes = buildIndex(products, names, readJson(SUMMARIES_FILE, {}), readJson(OVERRIDES_FILE, {}), reviews.dishes);
  // Pages that left the index answer 301 (see redirectsForMoves); a merge recorded in aliases.json wins over the vote.
  const previous = readJson<DishEntry[]>(DISHES_FILE, []);
  await writeFile(NAMES_FILE, stableJson(names));
  await writeFile(DISHES_FILE, JSON.stringify(dishes) + '\n');
  const redirects = redirectsForMoves(previous, dishes, readJson<Partial<DishRedirects>>(REDIRECTS_FILE, {}));
  for (const [from, to] of Object.entries(redirectsFor(aliases, new Set(dishes.filter(hasPage).map((dish) => dish.slug))))) {
    if (!(from in redirects.dishes) && !(from in redirects.categories)) continue;
    redirects.dishes[from] = to;
    delete redirects.categories[from];
  }
  const sorted = (map: Record<string, string>) => Object.fromEntries(Object.entries(map).sort(([a], [b]) => a.localeCompare(b)));
  await writeFile(REDIRECTS_FILE, stableJson({ dishes: sorted(redirects.dishes), categories: sorted(redirects.categories) }));
  return dishes;
}

if (process.argv[1]?.includes('build-index')) {
  writeIndex()
    .then((dishes) => {
      const rare = dishes.filter((dish) => dish.rarity >= 2).length;
      console.log(`wrote ${dishes.length} dishes (${rare} poco comunes o exóticos) to ${DISHES_FILE}`);
    })
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}
