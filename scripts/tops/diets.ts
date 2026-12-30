/**
 * The rankings by diet, made from what the menus state: where to eat and
 * which dishes. Pure, tested in tests/tops-diets.test.ts; the rules are
 * written for readers in components/tops/top-method.tsx: change both.
 */
import { chainOf } from '../../lib/chains';
import { TOP_TIER_ORDER, type TopEntry, type TopTier } from '../../lib/tops/schema';
import { statedDiets } from '../../lib/taxonomy/diets';
import type { DietSlug, DishEntry } from '../../lib/taxonomy/schema';
import { normalize, productKey, slugify } from '../../lib/text';
import { googleScore, type Reviews } from './broad';
import type { CatalogPlace, MenuLine } from './common';
import { onMenu, type CartaScale, type Seller } from './carta';
import { SHARE_FOR } from './rank';

/** Fewer things to eat than this and one more dessert would make a place "one to eat without gluten". */
export const MIN_OPTIONS = 3;
/** From these on, more options prove nothing else. */
const MANY_OPTIONS = 20;
const upTo = (value: number, many: number) => Math.min(1, Math.log(Math.max(1, value)) / Math.log(many));

type DietMenu = NonNullable<TopEntry['menu']>;

/**
 * 0-1: how much there is to choose from. A place that is about it counts as
 * one with a long menu; a little less when no menu of its own could be read,
 * and half when it could and says it of no dish.
 */
export const dietMenuScore = ({ versions, popular, about, unmarked }: DietMenu): number =>
  Math.min(1, about ? (versions > 0 ? 1 : unmarked ? 0.5 : 0.8) : 0.9 * upTo(versions, MANY_OPTIONS) + (popular ? 0.1 : 0));

/** What there is to choose weighs as much as the score of the whole place: a steakhouse with a 4.9 and one salad is no answer. */
export const DIET_SCALE: CartaScale = { weights: { google: 0.4, talk: 0.2, menu: 0.4 }, menuScore: dietMenuScore };

/**
 * Google's category or the name of the business says it is about that food. The
 * app's branches that sell it (`branches`, their names) must all say so: a
 * pizzeria with one "- Sin Gluten" menu among its others is not about it.
 */
export function isAbout(
  diet: DietSlug,
  { entity }: Pick<Seller, 'entity'>,
  listed: readonly Pick<CatalogPlace, 'id' | 'name'>[],
  branches: readonly string[],
  ids: ReadonlySet<string>,
): boolean {
  const says = (name: string) => statedDiets(name).includes(diet);
  return listed.some(({ id, name }) => ids.has(id) || says(name)) || says(entity.name) || (branches.length > 0 && branches.every(says));
}

/** Whether a menu of a business warns people with coeliac disease: then none of its gluten-free lines recommends it. */
export const isWarned = ({ entity }: Pick<Seller, 'entity'>, listed: readonly Pick<CatalogPlace, 'id' | 'vendorIds'>[], warned: ReadonlySet<string>): boolean =>
  [...entity.placeIds, ...entity.vendorIds, ...listed.flatMap(({ id, vendorIds }) => [id, ...vendorIds])].some((id) => warned.has(id));

/** What a business offers of the diet; null when it is too little to send anybody there. `hasMenu`: the catalog has a menu of it. */
export function dietMenu(lines: readonly MenuLine[], about: boolean, hasMenu = false): DietMenu | null {
  const menu = lines.length > 0 ? onMenu(lines) : { versions: 0, popular: false, ...(hasMenu ? { unmarked: true as const } : {}) };
  return about ? { ...menu, about } : menu.versions >= MIN_OPTIONS ? menu : null;
}

export interface DishSeller {
  id: string;
  lines: MenuLine[];
  reviews: Reviews | null;
}

/** The branches of a chain as one seller: eighteen Grido with the same dessert are one business that makes it. */
export function oneByChain(sellers: readonly (DishSeller & { name: string })[]): DishSeller[] {
  const groups = Map.groupBy(sellers, ({ id, name }) => chainOf(name)?.slug ?? id);
  return [...groups.values()].map((branches) => {
    const { id } = branches.reduce((shortest, branch) => (branch.name.length < shortest.name.length ? branch : shortest));
    return { id, lines: branches.flatMap(({ lines }) => lines), reviews: together(branches.flatMap(({ reviews }) => reviews ?? [])) };
  });
}

export interface DishRanked {
  dish: DishEntry;
  index: number;
  tier: TopTier;
  /** Businesses whose menu states it, and how many have it among their most ordered. */
  places: number;
  popular: number;
  reviews: Reviews | null;
  /** Its variants, the ones most places have first. */
  versions: { name: string; places: number }[];
  /** Who sells it, the best scored on Google first. */
  sellers: { id: string; lines: MenuLine[] }[];
}

/** A dish one or two places make is no "best dish without gluten" of the country. */
const MIN_PLACES = 3;
/** How many places make it says most; then the score of those places, and whether somebody has it among their most ordered. */
const DISH_WEIGHTS = { places: 0.6, google: 0.3, popular: 0.1 };

const DIET_WORDS = /\b(?:sin (?:gluten|tacc)|vegan[oa]s?|vegetarian[oa]s?|veggies?)\b/g;

/**
 * A dish by its base ("Hamburguesa de lentejas" is a burger): a list of twenty
 * burgers would say little. One without a base is looked up without its diet:
 * "Hamburguesa vegana de lentejas" is "Hamburguesa de lentejas".
 */
export function baseDishes(dishes: readonly DishEntry[]): (name: string) => { base: DishEntry; dish: DishEntry } | null {
  const bySlug = new Map(dishes.map((dish) => [dish.slug, dish]));
  const byName = new Map(dishes.flatMap((dish) => dish.names.map((name) => [name, dish] as const)));
  return (name) => {
    const dish = byName.get(productKey(name));
    if (!dish) return null;
    const plain = dish.family ? dish : (bySlug.get(slugify(normalize(dish.name).replace(DIET_WORDS, ' '))) ?? dish);
    return { base: (plain.family && bySlug.get(plain.family)) || plain, dish };
  };
}

export function rankDishes(sellers: readonly DishSeller[], baseOf: ReturnType<typeof baseDishes>): DishRanked[] {
  const found = new Map<string, { dish: DishEntry; sellers: Map<string, MenuLine[]>; versions: Map<string, Set<string>> }>();
  const reviewsOf = new Map(sellers.map(({ id, reviews }) => [id, reviews]));
  for (const { id, lines } of sellers)
    for (const line of lines) {
      const known = baseOf(line.name);
      if (!known) continue;
      const row = found.get(known.base.slug) ?? { dish: known.base, sellers: new Map(), versions: new Map() };
      row.sellers.set(id, [...(row.sellers.get(id) ?? []), line]);
      row.versions.set(known.dish.name, (row.versions.get(known.dish.name) ?? new Set()).add(id));
      found.set(known.base.slug, row);
    }
  const rows = [...found.values()].filter((row) => row.sellers.size >= MIN_PLACES);
  const most = Math.max(2, ...rows.map((row) => row.sellers.size));
  const score = (id: string) => googleScore(reviewsOf.get(id) ?? { rating: 0, count: 0 });
  return rows
    .map(({ dish, sellers: own, versions }) => {
      const reviews = together([...own.keys()].flatMap((id) => reviewsOf.get(id) ?? []));
      const popular = [...own.values()].filter((lines) => lines.some((line) => line.popular)).length;
      return {
        dish,
        index: Math.round(
          100 * (DISH_WEIGHTS.places * upTo(own.size, most) + DISH_WEIGHTS.google * (reviews ? googleScore(reviews) : 0) + (popular > 0 ? DISH_WEIGHTS.popular : 0)),
        ),
        places: own.size,
        popular,
        reviews,
        versions: [...versions].map(([name, ids]) => ({ name, places: ids.size })).sort((a, b) => b.places - a.places || a.name.localeCompare(b.name)),
        sellers: [...own].map(([id, lines]) => ({ id, lines })).sort((a, b) => score(b.id) - score(a.id) || a.id.localeCompare(b.id)),
      };
    })
    .sort((a, b) => b.index - a.index || b.places - a.places || a.dish.slug.localeCompare(b.dish.slug))
    .map((row, _, all) => ({ ...row, tier: TOP_TIER_ORDER.find((tier) => row.index >= SHARE_FOR[tier] * all[0].index)! }));
}

/** One score for several businesses, each by its reviews. */
function together(reviews: readonly Reviews[]): Reviews | null {
  const count = reviews.reduce((sum, item) => sum + item.count, 0);
  return count > 0 ? { rating: Math.round((10 * reviews.reduce((sum, item) => sum + item.rating * item.count, 0)) / count) / 10, count } : null;
}
