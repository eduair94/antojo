import type { Classification, DishEntry } from '../../lib/taxonomy/schema';
import { queryWords } from '../../lib/dish-query';
import { slugify } from '../../lib/text';
import { dishSignature } from './refine';

/**
 * Families of dishes: "Empanada" and its variants "Carne", "Pollo", "Jamón y
 * queso". Claude says of each dish which family it belongs to and what makes
 * it different there (families.ts); these rules turn that into the tree the
 * site reads. Pure, tested in tests/families.test.ts.
 */

export interface FamilyLabel {
  /** The base dish, as written by the model ("Empanada"). */
  family: string;
  /** What this one is within it ("Jamón y queso"); null for the base dish. */
  variant: string | null;
}

/** Dish slug → its label. */
export type Families = Record<string, FamilyLabel>;

/** A family with fewer variants than this gets no page made for it. */
export const MIN_VARIANTS = 3;

function mostUsed(uses: ReadonlyMap<string, number>): string {
  return [...uses].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length || a[0].localeCompare(b[0]))[0][0];
}

/**
 * Words Claude gave as a family that nobody orders by: a taste, a style or an
 * ingredient. Their dishes stand alone ("Pollo agridulce", "Cerdo a la naranja").
 */
const NOT_A_DISH: ReadonlySet<string> = new Set(
  ['Agridulce', 'Ahumado', 'Carne', 'Cebolla', 'Cerdo', 'Crema', 'Criollo', 'Degustación', 'Delicia', 'Dulce', 'Jamón', 'Manjar', 'Mongoliano', 'Verduras'].map(dishSignature),
);

type Member = Pick<DishEntry, 'slug' | 'name' | 'vendors' | 'drinkType'>;

export interface Family<T extends Member> {
  name: string;
  /** The dish that stands for the family; undefined when the index has none. */
  head: T | undefined;
  variants: { dish: T; label: string }[];
}

/**
 * Groups dishes into families. A family's name is written one way (the most
 * used one, plural and connectors aside) and its head is the dish of that
 * name, a curated one first. Families of one dish are left out.
 */
export function familyTree<T extends Member>(dishes: readonly T[], labels: Families, curated: ReadonlySet<string>): Family<T>[] {
  const groups = new Map<string, { names: Map<string, number>; members: T[] }>();
  for (const dish of dishes) {
    const label = labels[dish.slug];
    if (!label || dish.drinkType) continue;
    const signature = dishSignature(label.family);
    if (!signature || NOT_A_DISH.has(signature)) continue;
    const group: { names: Map<string, number>; members: T[] } = groups.get(signature) ?? { names: new Map(), members: [] };
    group.names.set(label.family, (group.names.get(label.family) ?? 0) + 1);
    group.members.push(dish);
    groups.set(signature, group);
  }
  const bySignature = new Map<string, T>();
  const rank = (dish: T) => (curated.has(dish.slug) ? Infinity : dish.vendors);
  for (const dish of dishes) {
    if (dish.drinkType) continue;
    const signature = dishSignature(dish.name);
    const known = bySignature.get(signature);
    if (!known || rank(dish) > rank(known)) bySignature.set(signature, dish);
  }
  const families = new Map<string, Family<T>>();
  for (const [signature, { names, members }] of groups) {
    const head = bySignature.get(signature);
    const variants = members.flatMap((dish) => {
      const label = labels[dish.slug].variant?.trim();
      return dish !== head && label ? [{ dish, label: label[0].toUpperCase() + label.slice(1) }] : [];
    });
    if (variants.length > 0) families.set(signature, { name: mostUsed(names), head, variants });
  }
  flatten(families);
  return [...families.values()]
    .filter(({ head, variants }) => head || variants.length >= MIN_VARIANTS)
    .map((family) => ({ ...family, variants: distinctLabels(family.variants) }))
    .sort((a, b) => b.variants.length - a.variants.length || a.name.localeCompare(b.name));
}

/**
 * One level only. "Red velvet" is a variant of "Torta" and has two of its
 * own: they join Torta as "Red velvet, en vaso". A dish with several variants
 * of its own ("Tortuga", a bread with 17) stays a base dish instead.
 */
function flatten<T extends Member>(families: Map<string, Family<T>>): void {
  const headed = new Map([...families].flatMap(([key, family]) => (family.head ? [[family.head.slug, key] as const] : [])));
  for (const family of families.values()) {
    family.variants = family.variants.flatMap((variant) => {
      const key = headed.get(variant.dish.slug);
      const own = key === undefined ? undefined : families.get(key);
      if (!own || own === family) return [variant];
      if (own.variants.length >= MIN_VARIANTS) return [];
      families.delete(key!);
      return [variant, ...own.variants.map(({ dish, label }) => ({ dish, label: `${variant.label}, ${label[0].toLowerCase()}${label.slice(1)}` }))];
    });
  }
  for (const [key, { variants }] of families) if (variants.length === 0) families.delete(key);
}

/** Most sold first; two variants with one label ("Carrot cake" and "Torta de zanahoria") keep it on the first, the other goes by its name. */
function distinctLabels<T extends Member>(variants: { dish: T; label: string }[]): { dish: T; label: string }[] {
  const used = new Set<string>();
  return [...variants]
    .sort((a, b) => b.dish.vendors - a.dish.vendors || a.dish.slug.localeCompare(b.dish.slug))
    .map(({ dish, label }) => {
      const signature = dishSignature(label);
      if (used.has(signature)) return { dish, label: dish.name };
      used.add(signature);
      return { dish, label };
    });
}

/** Dish names that are the same variant of one family, by their labels: candidates for one dish, still to be judged. */
export function sameVariants(dishes: Iterable<string>, labels: Families): string[][] {
  const groups = new Map<string, string[]>();
  for (const dish of dishes) {
    const label = labels[slugify(dish)];
    if (!label?.variant) continue;
    const key = `${dishSignature(label.family)}|${dishSignature(label.variant)}`;
    groups.set(key, [...(groups.get(key) ?? []), dish]);
  }
  return [...groups.values()].filter((group) => group.length > 1);
}

/** A base dish with the names under it still to be judged, and the variants the index already has. */
export interface BaseDish {
  dish: string;
  keys: string[];
  /** Dish names, as the labels write them, most used first. */
  variants: string[];
}

/**
 * Product names filed under the base dish of a family although they say more
 * than its name: "tacos de cerdo x3" under "Tacos", when the index has other
 * kinds of taco. Some are a place's own name for it ("tacos locos") and stay;
 * the rest are variants the classifier dropped (split.ts asks which). `plain`
 * are the ones already judged to stay where they are.
 */
export function lostVariants(names: Record<string, Classification>, labels: Families, plain: Record<string, string> = {}): BaseDish[] {
  const uses = new Map<string, number>();
  for (const { dish } of Object.values(names)) if (dish) uses.set(dish, (uses.get(dish) ?? 0) + 1);
  const variants = new Map<string, string[]>();
  for (const dish of [...uses.keys()].sort((a, b) => uses.get(b)! - uses.get(a)! || a.localeCompare(b))) {
    const label = labels[slugify(dish)];
    if (!label?.variant) continue;
    const signature = dishSignature(label.family);
    variants.set(signature, [...(variants.get(signature) ?? []), dish]);
  }
  const bases = new Map<string, BaseDish>();
  for (const [key, { dish }] of Object.entries(names)) {
    if (!dish || plain[key] === dish) continue;
    const signature = dishSignature(dish);
    const known = variants.get(signature);
    // A base dish is one whose own label has no variant: "Red velvet" is a Torta, though it has kinds of its own.
    if (!known || known.length < MIN_VARIANTS || labels[slugify(dish)]?.variant) continue;
    const own = new Set(signature.split(' '));
    const saysMore = dishSignature(queryWords(key).join(' '))
      .split(' ')
      .some((word) => word && !own.has(word));
    if (!saysMore) continue;
    const base = bases.get(dish) ?? { dish, keys: [], variants: known };
    base.keys.push(key);
    bases.set(dish, base);
  }
  return [...bases.values()].sort((a, b) => b.keys.length - a.keys.length || a.dish.localeCompare(b.dish));
}
