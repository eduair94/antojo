/**
 * Step 3: group the classified catalog into canonical dishes and write
 * data/taxonomy/dishes.json, the index the site reads. No model calls.
 *
 *   npx tsx scripts/taxonomy/build-index.ts
 */
import { writeFile } from 'node:fs/promises';
import { photoId, showsFood, type PhotoInsight } from '../../lib/photo-insight';
import { emptyLines, isPriceHeld, labelOfLine, type Lines } from '../../lib/taxonomy/line-labels';
import { asksOf, type DietAsks } from '../../lib/taxonomy/diet-asks';
import { dietsOf } from '../../lib/taxonomy/diets';
import { drinkTypeOfEntry } from '../../lib/taxonomy/drinks';
import {
  DIET_SLUGS,
  UNINDEXED_CATEGORIES,
  hasPage,
  isDrinkCategory,
  makersOf,
  type Classification,
  type DishEntry,
  type DishRedirects,
  type FamilyNumbers,
  type Rarity,
} from '../../lib/taxonomy/schema';
import { queryWords as words } from '../../lib/dish-query';
import { CURATED } from '../../lib/dishes';
import { normalize, productKey, slugify } from '../../lib/text';
import {
  ALIASES_FILE,
  DIET_ASKS_FILE,
  DISHES_FILE,
  FAMILIES_FILE,
  LINES_FILE,
  NAMES_FILE,
  OVERRIDES_FILE,
  PHOTOS_FILE,
  PRODUCTS_FILE,
  REDIRECTS_FILE,
  REVIEWS_FILE,
  SUMMARIES_FILE,
  linesJson,
  pictured,
  readJson,
  readLines,
  refOf,
  stableJson,
  type DumpedProduct,
} from './common';
import { familyTree, MIN_VARIANTS, type Families } from './family-tree';
import { dishSignature, emptyReviews, redirectsFor, redirectsForMoves, refineLines, refineNames, type Aliases, type DishVerdict, type Reviews } from './refine';

/** Prices under this are placeholders ("$1, elegí gustos"), not prices. */
const MIN_REAL_PRICE = 40;
const MAX_PHOTOS = 6;
/** A base dish no menu names ("Sopa") is made only when this many places sell some variant of it. */
const MIN_PLACES_FOR_BASE = 5;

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

/** Without the bottles of liquor stores, unless nobody else sells it: next to the glass others serve they bend the typical price. */
function withoutShops(products: DumpedProduct[]): DumpedProduct[] {
  return products.some((product) => !product.shop && !product.unpriced) ? products.filter((product) => !product.shop) : products;
}

/** Who sells some products and for how much. */
function numbersOf(found: DumpedProduct[]): FamilyNumbers {
  const all = withoutShops(found);
  const products = all.filter((product) => !product.unpriced);
  const sellers = new Set(products.map((product) => product.vendorId));
  const unpriced = new Set(all.filter((product) => product.unpriced && !sellers.has(product.vendorId)).map((product) => product.vendorId)).size;
  const prices = products.map((product) => product.price).filter((price): price is number => price != null && price >= MIN_REAL_PRICE);
  return {
    vendors: sellers.size,
    ...(unpriced ? { unpriced } : {}),
    appVendors: new Set(products.filter((product) => !product.ownMenu).map((product) => product.vendorId)).size,
    delivers: anyDelivers(products),
    min: prices.length ? prices.reduce((least, price) => Math.min(least, price), Infinity) : null,
    median: median(prices),
  };
}

/** Hand fixes for what the classifier got wrong, keyed by dish slug (data/taxonomy/overrides.json). */
export type Overrides = Record<
  string,
  Partial<Pick<DishEntry, 'name' | 'category' | 'cuisine' | 'rarity' | 'query' | 'summary' | 'drinkType'>> & { family?: string; variant?: string | null }
>;

/**
 * Groups products into dishes, and drinks into drink entries (with their kind
 * of drink, see lib/taxonomy/drinks.ts). `names` are the refined labels (see refine.ts)
 * and `lines` those of the menu sections where a name is another dish (contexts.ts);
 * `verdicts` are the review's label per dish slug, and `overrides` (hand fixes) win over everything.
 */
export function buildIndex(
  products: DumpedProduct[],
  names: Record<string, Classification>,
  summaries: Record<string, string>,
  overrides: Overrides = {},
  verdicts: Record<string, DishVerdict> = {},
  families: Families = {},
  previous: readonly DishEntry[] = [],
  dietAsks: DietAsks = {},
  photoInsights: Record<string, PhotoInsight> = {},
  lines: Lines = emptyLines(),
): DishEntry[] {
  /** `keys`: names that are this dish wherever they are; `also`: names that are it only in some sections. */
  type Group = { products: DumpedProduct[]; labels: Classification[]; keys: Map<string, number>; also: Map<string, number> };
  const groups = new Map<string, Group>();
  for (const product of products) {
    const key = productKey(product.name);
    const own = labelOfLine(lines, refOf(product));
    const label = own ?? names[key];
    if (isPriceHeld(lines, refOf(product), product.price)) continue;
    if (!label?.dish || UNINDEXED_CATEGORIES.has(label.category)) continue;
    const slug = slugify(label.dish);
    if (!slug) continue;
    const group: Group = groups.get(slug) ?? { products: [], labels: [], keys: new Map(), also: new Map() };
    group.products.push(product);
    group.labels.push(label);
    const spelled = own && slugify(names[key]?.dish ?? '') !== slug ? group.also : group.keys;
    spelled.set(key, (spelled.get(key) ?? 0) + 1);
    groups.set(slug, group);
  }

  const dishes: DishEntry[] = [];
  for (const [slug, group] of groups) {
    group.products = withoutShops(group.products);
    const numbers = numbersOf(group.products);
    const cityCounts = new Map<string, number>();
    for (const product of group.products) if (product.city && !product.unpriced) cityCounts.set(product.city, (cityCounts.get(product.city) ?? 0) + 1);
    const photos: string[] = [];
    const photoVendors = new Set<string>();
    for (const product of group.products) {
      if (photos.length >= MAX_PHOTOS) break;
      if (!product.image || photoVendors.has(product.vendorId) || !showsFood(photoInsights[photoId(product.image) ?? ''])) continue;
      photoVendors.add(product.vendorId);
      photos.push(product.image);
    }
    const byUse = (used: Map<string, number>) => [...used.entries()].sort((a, b) => b[1] - a[1]).map(([key]) => key);
    const keys = byUse(group.keys);
    const also = byUse(group.also);
    const { family: _family, variant: _variant, ...fix } = overrides[slug] ?? {};
    const verdict = verdicts[slug];
    const name = mode(group.labels.map((label) => label.dish!));
    // A dish is of a diet when half of its lines state it, and worth asking about when two thirds state it or may be of it: a guess needs more of them.
    const lineDiets = group.products.map((product) => ({ stated: dietsOf(product), ask: asksOf(pictured(product, photoInsights), dietAsks, name) }));
    const enough = (votes: number, share: number) => votes > 0 && votes / group.products.length >= share;
    const diets = DIET_SLUGS.filter((diet) => enough(lineDiets.filter(({ stated }) => stated.includes(diet)).length, 1 / 2));
    const ask = DIET_SLUGS.filter((diet) => !diets.includes(diet) && enough(lineDiets.filter(({ stated, ask }) => stated.includes(diet) || ask.includes(diet)).length, 2 / 3));

    const category = fix.category ?? verdict?.category ?? mode(group.labels.map((label) => label.category));
    dishes.push({
      slug,
      name,
      category,
      cuisine: verdict?.cuisine ?? mode(group.labels.map((label) => label.cuisine)),
      rarity: rarityFor(verdict ? [verdict.rarity] : group.labels.map((label) => label.rarity), makersOf(numbers)),
      diets,
      ...(ask.length > 0 ? { ask } : {}),
      query: bestQuery(name, new Map([...group.also, ...group.keys])),
      summary: summaries[slug] ?? '',
      vendors: numbers.vendors,
      ...(numbers.unpriced ? { unpriced: numbers.unpriced } : {}),
      appVendors: numbers.appVendors,
      delivers: numbers.delivers,
      products: group.products.filter((product) => !product.unpriced).length,
      cities: [...cityCounts.entries()].sort((a, b) => b[1] - a[1]).map(([city]) => city),
      min: numbers.min,
      median: numbers.median,
      photos,
      names: keys,
      ...(also.length > 0 ? { alsoNamed: also } : {}),
      ...(isDrinkCategory(category) ? { drinkType: verdict?.drinkType ?? drinkTypeOfEntry(fix.name ?? name, category, [...keys, ...also]) } : {}),
      ...fix,
    });
  }
  const joined = joinFamilies(dishes, (slug) => groups.get(slug)?.products ?? [], withHandFixes(families, overrides), previous);
  for (const dish of joined) {
    if (!isMade(dish)) continue;
    const { family: _family, variant: _variant, ...fix } = overrides[dish.slug] ?? {};
    Object.assign(dish, { summary: summaries[dish.slug] ?? '' }, fix);
  }
  return joined.sort((a, b) => b.vendors - a.vendors || a.slug.localeCompare(b.slug));
}

/** Families after the hand fixes: `family` and `variant` in overrides.json win over Claude's answer. */
function withHandFixes(families: Families, overrides: Overrides): Families {
  const fixed = { ...families };
  for (const [slug, { family, variant }] of Object.entries(overrides)) {
    if (family === undefined && variant === undefined) continue;
    const known = families[slug];
    const name = family ?? known?.family;
    if (name) fixed[slug] = { family: name, variant: variant === undefined ? (known?.variant ?? null) : variant };
  }
  return fixed;
}

/**
 * Ties each variant to its base dish and gives the base dish the numbers of
 * all of them. A family of several variants whose base dish nobody sells by
 * that name alone ("Sopa") gets an entry of its own, so it has a page. That
 * page keeps the address it had in the `previous` index, whichever spelling
 * is the most used this week ("Sopa", "Sopas").
 */
function joinFamilies(dishes: DishEntry[], productsOf: (slug: string) => DumpedProduct[], families: Families, previous: readonly DishEntry[]): DishEntry[] {
  const made: DishEntry[] = [];
  const before = new Map(previous.filter(isMade).map((dish) => [dishSignature(dish.name), dish]));
  const taken = new Set(dishes.map((dish) => dish.slug));
  for (const { name: mostUsed, head: known, variants } of familyTree(dishes, families, CURATED_SLUGS)) {
    const { slug, name } = before.get(dishSignature(mostUsed)) ?? { slug: slugify(mostUsed), name: mostUsed };
    if (!known && (variants.length < MIN_VARIANTS || taken.has(slug))) continue;
    const members = variants.map(({ dish }) => dish);
    const head = known ?? baseDish(slug, name, members);
    const whole = numbersOf([head, ...members].flatMap((dish) => productsOf(dish.slug)));
    if (!known) {
      if (whole.vendors < MIN_PLACES_FOR_BASE) continue;
      made.push(head);
    }
    for (const { dish, label } of variants) Object.assign(dish, { family: head.slug, variant: label });
    head.whole = whole;
  }
  return [...dishes, ...made];
}

const CURATED_SLUGS: ReadonlySet<string> = new Set(CURATED.map((dish) => dish.slug));

/** An entry made for a family (baseDish): no product carries its bare name. */
const isMade = (dish: Pick<DishEntry, 'names' | 'alsoNamed' | 'whole'>) => dish.names.length === 0 && !dish.alsoNamed && dish.whole !== undefined;

/** A family's own entry when no product goes by its bare name: what its variants share, no product names. */
function baseDish(slug: string, name: string, variants: DishEntry[]): DishEntry {
  return {
    slug,
    name,
    category: mode(variants.map((dish) => dish.category)),
    cuisine: mode(variants.map((dish) => dish.cuisine)),
    rarity: Math.min(...variants.map((dish) => dish.rarity)) as Rarity,
    diets: [],
    query: normalize(name),
    summary: '',
    vendors: 0,
    appVendors: 0,
    delivers: null,
    products: 0,
    cities: [],
    min: null,
    median: null,
    photos: variants.flatMap((dish) => dish.photos.slice(0, 1)).slice(0, MAX_PHOTOS),
    names: [],
  };
}

export async function writeIndex(): Promise<DishEntry[]> {
  const products = readJson<DumpedProduct[]>(PRODUCTS_FILE, []);
  if (products.length === 0) throw new Error(`No products in ${PRODUCTS_FILE}: run catalog-dump first`);
  const aliases = readJson<Aliases>(ALIASES_FILE, {});
  const reviews = readJson<Reviews>(REVIEWS_FILE, emptyReviews());
  // names.json keeps the best current label of every name, so the site reads the same labels the index was built from.
  const names = refineNames(readJson(NAMES_FILE, {}), aliases, reviews);
  const lines = refineLines(readLines(), aliases);
  // Pages that left the index answer 301 (see redirectsForMoves); a merge recorded in aliases.json wins over the vote.
  const previous = readJson<DishEntry[]>(DISHES_FILE, []);
  const dishes = buildIndex(
    products,
    names,
    readJson(SUMMARIES_FILE, {}),
    readJson(OVERRIDES_FILE, {}),
    reviews.dishes,
    readJson<Families>(FAMILIES_FILE, {}),
    previous,
    readJson<DietAsks>(DIET_ASKS_FILE, {}),
    readJson<Record<string, PhotoInsight>>(PHOTOS_FILE, {}),
    lines,
  );
  await writeFile(NAMES_FILE, stableJson(names));
  await writeFile(LINES_FILE, linesJson(lines));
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
