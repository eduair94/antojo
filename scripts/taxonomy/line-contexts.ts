import { contextKey, labelOfLine, sameDish, sectionKey, sellerKey, type Lines } from '../../lib/taxonomy/line-labels';
import { isDrinkCategory, type Classification } from '../../lib/taxonomy/schema';
import { productKey } from '../../lib/text';
import { refOf, type DumpedProduct } from './common';
import type { Families } from './family-tree';

/**
 * Which product names need more than their name to be told apart, and what to
 * do with the answers (contexts.ts asks). Pure, tested in tests/line-contexts.test.ts.
 */

/** Sections that say how a line is sold, not what it is: each place is asked on its own there. */
const GENERIC =
  /^$|promo|oferta|destacad|recomend|vendid|pedid|popular|favorit|novedad|nuev[oa]s?$|especial|sugerenc|^menu|^carta|^otros?|^varios|combo|descuento|imperdible|temporada|^platos?$|principal/;
const DRINK_SECTION = /bebida|refresco|caf|cerve|jugo|vino|trago|coctel|licuad|infusi|\bte\b|gaseosa|drink|barra|whisk|espresso|smoothie|limonada|batido/;
/** A family with this many dishes is a kind of food ("Empanada", "Pizza"): a name that holds its word says what it is. */
const DISHES_OF_A_KIND = 8;
/** A name takes another dish with more than half of its places, or with this many and more than any other. */
const PLACES_TO_RENAME = 3;

const singular = (word: string) => word.replace(/(es|s)$/, '');
const wordsOf = (key: string) => key.split(' ').filter(Boolean).map(singular);
const headOf = (dish: string) => wordsOf(productKey(dish))[0] ?? '';

/** The lines of one name that stand or fall together: those of a section or, where the section says nothing, those of one place. */
export interface Context {
  /** Its key in lines.json. */
  key: string;
  products: DumpedProduct[];
  /** No section and no description: nothing but the name. */
  unread: boolean;
  /** True when the section already says what the name's label says, or there is nothing to read: not asked. */
  plain: boolean;
}

export interface NameContexts {
  /** Product key. */
  name: string;
  label: Classification;
  contexts: Context[];
}

/** Names found in more than one context whose own words do not say the dish, with at least one context worth asking about. */
export function ambiguousNames(products: readonly DumpedProduct[], names: Record<string, Classification>, families: Families): NameContexts[] {
  // Families, not dish names: many dishes start with "New" ("New York", "New York roll") and it says nothing of what they are.
  const sizes = new Map<string, number>();
  for (const { family } of Object.values(families)) sizes.set(family, (sizes.get(family) ?? 0) + 1);
  const kinds = new Set([...sizes].filter(([, size]) => size >= DISHES_OF_A_KIND).map(([family]) => headOf(family)));

  const byName = new Map<string, DumpedProduct[]>();
  const keys = new Map<string, string>();
  for (const product of products) {
    const key = keys.get(product.name) ?? productKey(product.name);
    keys.set(product.name, key);
    if (!names[key]?.dish) continue;
    const known = byName.get(key);
    if (known) known.push(product);
    else byName.set(key, [product]);
  }

  const found: NameContexts[] = [];
  for (const [name, lines] of byName) {
    const label = names[name];
    const head = headOf(label.dish!);
    if (kinds.has(head) && wordsOf(name).includes(head)) continue;
    const contexts = new Map<string, Context>();
    for (const product of lines) {
      const ref = refOf(product);
      const section = sectionKey(product.section);
      const generic = GENERIC.test(section);
      const key = generic ? sellerKey(ref, product.vendorId) : contextKey(ref);
      const known = contexts.get(key);
      if (known) known.products.push(product);
      else
        contexts.set(key, {
          key,
          products: [product],
          unread: generic && !product.description && !section,
          plain: generic ? !product.description && !section : wordsOf(section).includes(head) || (isDrinkCategory(label.category) && DRINK_SECTION.test(section)),
        });
    }
    if (contexts.size > 1 && [...contexts.values()].some(({ plain }) => !plain)) found.push({ name, label, contexts: [...contexts.values()] });
  }
  return found;
}

/** Context key → slug of the dish its name had when it was judged to be right; asked again if the name's label changes. */
export type Checked = Record<string, string>;

const places = ({ products }: Context) => new Set(products.map(({ vendorId }) => vendorId)).size;

/**
 * The label of a name and of its contexts, once each context has its own: the
 * name alone stands for what most places sell under it ("New York", a roll in
 * 27 places and a breakfast in one), and lines.json keeps only the contexts
 * that are something else. What a report corrected is never touched.
 */
export function settle(entry: NameContexts, answers: ReadonlyMap<string, Classification>, lines: Lines): { label: Classification; labels: Record<string, Classification | null> } {
  // A line with no section and no description says nothing but its name: it is what the name is, and has no say in what that is.
  const own = entry.contexts.filter(({ unread }) => !unread).map((context) => ({ context, label: answers.get(context.key) ?? lines.labels[context.key] ?? entry.label }));
  const votes = new Map<string, { label: Classification; places: number }>();
  for (const { context, label } of own) {
    if (!label.dish) continue;
    const vote = votes.get(productKey(label.dish)) ?? { label, places: 0 };
    vote.places += places(context);
    votes.set(productKey(label.dish), vote);
  }
  const current = votes.get(productKey(entry.label.dish ?? ''))?.places ?? 0;
  const first = [...votes.values()].sort((a, b) => b.places - a.places)[0];
  const total = [...votes.values()].reduce((sum, vote) => sum + vote.places, 0);
  const label = first && first.places > current && (first.places * 2 > total || first.places >= PLACES_TO_RENAME) ? first.label : entry.label;
  const labels: Record<string, Classification | null> = {};
  for (const { key, unread } of entry.contexts) if (unread && lines.labels[key] && lines.labels[key].by !== REPORTED) labels[key] = null;
  for (const { context, label: mine } of own) {
    if (lines.labels[context.key]?.by === REPORTED) continue;
    labels[context.key] = sameDish(mine.dish, label.dish) && mine.category === label.category ? null : mine;
  }
  return { label, labels };
}

/** `by` of a label that came from a report (scripts/reports/review.ts). */
export const REPORTED = 'reporte';

/** What is left to ask of a name: contexts without a label of their own that nobody judged, or judged when the name was another dish. */
export const pendingContexts = ({ label, contexts }: NameContexts, lines: Lines, checked: Checked): Context[] =>
  contexts.filter(({ key, plain, products }) => !plain && !labelOfLine(lines, refOf(products[0])) && checked[key] !== productKey(label.dish ?? ''));
