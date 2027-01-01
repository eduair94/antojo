import { hasPage, type CategorySlug, type Classification, type CuisineSlug, type DishRedirects, type DrinkTypeSlug, type Rarity } from '../../lib/taxonomy/schema';
import type { Lines } from '../../lib/taxonomy/line-labels';
import { normalize, slugify } from '../../lib/text';

/**
 * Corrections layered on the classifier's labels, kept apart from it so a
 * re-label never loses them:
 * - aliases (consolidate.ts): dish name → the name it merges into, for the
 *   same dish written differently ("Milanesa en pan" → "Milanesa al pan").
 * - reviews (review.ts): Claude's second look at each dish (category, cuisine,
 *   rarity) and the product names it found under the wrong dish.
 * Hand fixes in overrides.json still win over both (see build-index.ts).
 */

export type Aliases = Record<string, string>;

export interface DishVerdict {
  category: CategorySlug;
  cuisine: CuisineSlug;
  rarity: Rarity;
  /** Kind of drink, for drinks: wins over the word rules of lib/taxonomy/drinks.ts. */
  drinkType?: DrinkTypeSlug;
  /** The model that said so when it was not Claude (gemini.ts). */
  by?: string;
}

export interface Reviews {
  /** Dish slug → the reviewed label. */
  dishes: Record<string, DishVerdict>;
  /** Product key → corrected label, for names grouped under the wrong dish. */
  names: Record<string, Classification>;
  /** Product keys already reviewed: only new ones are sent again. */
  checked: string[];
}

export const emptyReviews = (): Reviews => ({ dishes: {}, names: {}, checked: [] });

/** "A la pizza" is a way to serve meat, chicken or potatoes: under tomato and cheese. */
const PIZZA_STYLE = /\ba la pizza\b/g;

/** "Bondiola a la pizza" is pork and "Pizza de bondiola" a pizza: they say the same words, and were merged until a report said so (2027-01-01). */
function oneIsPizza(a: string, b: string): boolean {
  const names = [normalize(a), normalize(b)];
  return names.some((name) => name.search(PIZZA_STYLE) > 0) && names.some((name) => /^pizzas?\b/.test(name));
}

/** Follows merges to the surviving dish name ("A" → "B" → "C" gives "C"); stops on a cycle, and before a merge of two foods. */
export function canonicalDish(aliases: Aliases, dish: string): string {
  const seen = new Set<string>();
  let current = dish;
  while (aliases[current] !== undefined && !seen.has(current) && !oneIsPizza(dish, aliases[current])) {
    seen.add(current);
    current = aliases[current];
  }
  return current;
}

/** Labels after the review's corrections and the merges: what the index and the site read. */
export function refineNames(names: Record<string, Classification>, aliases: Aliases, reviews: Reviews): Record<string, Classification> {
  const refined: Record<string, Classification> = {};
  for (const [key, label] of Object.entries(names)) {
    const fixed = reviews.names[key] ?? label;
    refined[key] = fixed.dish ? { ...fixed, dish: canonicalDish(aliases, fixed.dish) } : fixed;
  }
  return refined;
}

/** The same merges for the labels of lines.json, so a line and a name of one dish lead to one page. */
export function refineLines(lines: Lines, aliases: Aliases): Lines {
  const labels = Object.fromEntries(Object.entries(lines.labels).map(([key, label]) => [key, label.dish ? { ...label, dish: canonicalDish(aliases, label.dish) } : label]));
  return { ...lines, labels };
}

type IndexedDish = { slug: string; name: string; names: string[]; category: string; vendors: number; rarity: number };

/**
 * Redirects for the pages of the previous index that are not pages any more.
 * An old page goes to the dish page that now holds more than half of its
 * product names (a rename or a merge); one made for a family, which has no
 * names of its own, to the page of that name ("Sopa" → "Sopas"); otherwise to its category, because a
 * dish that lost a misfiled name or became a combo has no honest substitute.
 * Earlier redirects are kept and re-aimed, so a URL that once worked keeps
 * working after later runs; a slug that is a page again is dropped.
 */
export function redirectsForMoves(previous: readonly IndexedDish[], current: readonly IndexedDish[], earlier: Partial<DishRedirects> = {}): DishRedirects {
  const pages = new Set(current.filter(hasPage).map((dish) => dish.slug));
  const owner = new Map<string, string>();
  for (const dish of current) for (const key of dish.names) owner.set(key, dish.slug);
  const named = new Map<string, string>();
  for (const dish of [...current].filter(hasPage).sort((a, b) => a.vendors - b.vendors)) named.set(dishSignature(dish.name), dish.slug);
  const redirects: DishRedirects = { dishes: {}, categories: {} };
  const placed = (slug: string) => pages.has(slug) || slug in redirects.dishes || slug in redirects.categories;
  for (const dish of previous) {
    if (!hasPage(dish) || pages.has(dish.slug)) continue;
    const votes = new Map<string, number>();
    for (const key of dish.names) {
      const target = owner.get(key);
      if (target) votes.set(target, (votes.get(target) ?? 0) + 1);
    }
    const sameName = dish.names.length === 0 ? named.get(dishSignature(dish.name)) : undefined;
    if (sameName) {
      redirects.dishes[dish.slug] = sameName;
      continue;
    }
    const best = [...votes.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    if (best && best[0] !== dish.slug && pages.has(best[0]) && best[1] * 2 > dish.names.length) redirects.dishes[dish.slug] = best[0];
    else redirects.categories[dish.slug] = dish.category;
  }
  for (const [from, to] of Object.entries(earlier.dishes ?? {})) {
    if (placed(from)) continue;
    if (pages.has(to)) redirects.dishes[from] = to;
    else if (redirects.dishes[to] && redirects.dishes[to] !== from) redirects.dishes[from] = redirects.dishes[to];
    else if (redirects.categories[to]) redirects.categories[from] = redirects.categories[to];
  }
  for (const [from, category] of Object.entries(earlier.categories ?? {})) if (!placed(from)) redirects.categories[from] = category;
  return redirects;
}

/** Slug of every merged dish name → slug of the dish page it joined, when the old slug is not a page itself. */
export function redirectsFor(aliases: Aliases, liveSlugs: ReadonlySet<string>): Record<string, string> {
  const redirects: Record<string, string> = {};
  for (const dish of Object.keys(aliases)) {
    const from = slugify(dish);
    const to = slugify(canonicalDish(aliases, dish));
    if (from && to && from !== to && !liveSlugs.has(from) && liveSlugs.has(to)) redirects[from] = to;
  }
  return redirects;
}

const CONNECTORS = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'con', 'y', 'e', 'a', 'al', 'en']);

/**
 * One form for a word and its plural, enough to compare names: "quesos" →
 * "queso", "alfajores" → "alfajor". After these letters a final e goes too:
 * nothing in "scones" says whether its singular is "scon" or "scone".
 */
function singular(word: string): string {
  if (word.length > 4 && /[rlndzj]es?$/.test(word)) return word.replace(/es?$/, '');
  if (word.length > 3 && word.endsWith('s')) return word.slice(0, -1);
  return word;
}

/**
 * Words of a dish name without connectors, order or plurals: "Empanadas de
 * cebolla y queso" and "Empanada de queso y cebolla" share one. Numbers stay
 * ("Hamburguesa 3 quesos" is not "Hamburguesa con queso"), and so does
 * "a la pizza", which is no pizza.
 */
export function dishSignature(dish: string): string {
  const words = normalize(dish)
    .replace(PIZZA_STYLE, 'alapizza')
    .replace(/[^a-z0-9ñ ]+/g, ' ')
    .split(' ')
    .filter((word) => word && !CONNECTORS.has(word))
    .map(singular);
  return [...new Set(words)].sort().join(' ');
}

/** Dish names that share a signature: candidates for one dish, still to be judged. */
export function signatureGroups(dishes: Iterable<string>): string[][] {
  const groups = new Map<string, string[]>();
  for (const dish of dishes) {
    const signature = dishSignature(dish);
    if (!signature) continue;
    groups.set(signature, [...(groups.get(signature) ?? []), dish]);
  }
  return [...groups.values()].filter((group) => group.length > 1);
}

/** Joins sets that share a name (union-find): each component is one candidate dish. */
export function mergeComponents(sets: string[][]): string[][] {
  const parent = new Map<string, string>();
  const find = (name: string): string => {
    let root = name;
    while (parent.get(root) !== root) root = parent.get(root)!;
    parent.set(name, root);
    return root;
  };
  for (const set of sets) {
    for (const name of set) if (!parent.has(name)) parent.set(name, name);
    for (const name of set.slice(1)) parent.set(find(name), find(set[0]));
  }
  const members = new Map<string, string[]>();
  for (const name of parent.keys()) members.set(find(name), [...(members.get(find(name)) ?? []), name]);
  return [...members.values()].filter((group) => group.length > 1);
}

/**
 * Turns groups of names of one dish into aliases. The survivor is a protected
 * name if the group has one (curated dishes keep their URL), then a preferred
 * one (the best spelled, as judged), then the most used, then the shortest.
 */
export function aliasesFromGroups(
  groups: string[][],
  usage: ReadonlyMap<string, number>,
  protectedNames: ReadonlySet<string> = new Set(),
  preferred: ReadonlySet<string> = new Set(),
): Aliases {
  const rank = (name: string) => [protectedNames.has(name) ? 0 : 1, preferred.has(name) ? 0 : 1, -(usage.get(name) ?? 0), name.length, name] as const;
  const better = (a: string, b: string) => {
    const [x, y] = [rank(a), rank(b)];
    for (let index = 0; index < x.length; index++) if (x[index] !== y[index]) return x[index] < y[index];
    return false;
  };
  const aliases: Aliases = {};
  for (const group of groups) {
    if (group.length < 2) continue;
    const survivor = group.reduce((best, name) => (better(name, best) ? name : best));
    for (const name of group) if (name !== survivor && !oneIsPizza(name, survivor)) aliases[name] = survivor;
  }
  return aliases;
}
