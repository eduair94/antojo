import { productKey, slugify } from '../text';
import type { Classification } from './schema';

/**
 * What a menu line is, when its name alone does not say it: "New York" is a
 * sushi roll under "Rolls clásicos", a cookie under "Cookies" and a breakfast
 * under "Desayuno y merienda". names.json holds one label per name;
 * data/taxonomy/lines.json holds these, and wins. Two ways in:
 * - name and menu section, for every place that writes it so
 *   (scripts/taxonomy/contexts.ts);
 * - name, section and place, for one line somebody reported
 *   (scripts/reports/review.ts). It goes before the other.
 * Pure, tested in tests/line-labels.test.ts.
 */
export interface Lines {
  /** Context key (`contextKey`, `sellerKey`) → what the line is. */
  labels: Record<string, Classification>;
  /** `sellerKey` → a price found wrong: the line stays out while it still says that price. */
  held: Record<string, number>;
}

export const emptyLines = (): Lines => ({ labels: {}, held: {} });

/** What is needed to tell a line from another with the same name. */
export interface LineRef {
  name: string;
  section?: string | null;
  /** Who sells it: app branches' ids, and `carta:<Google id>` for a place's own menu, as in the dump and the rows of a dish. */
  sellers?: readonly string[];
}

/** Names and sections repeat across the lines of a menu and of a dish, and reading one takes 0.03 ms: kept by their text, emptied when full. */
const keys = new Map<string, string>();
const KEYS_KEPT = 200_000;
function keyOf(text: string): string {
  let key = keys.get(text);
  if (key === undefined) {
    if (keys.size >= KEYS_KEPT) keys.clear();
    keys.set(text, (key = productKey(text)));
  }
  return key;
}

/** A menu section as it is compared between places: "Hot Rolls (10 piezas)" and "HOT ROLLS" are one. */
export const sectionKey = (section: string | null | undefined): string => (section ? keyOf(section) : '');

export const contextKey = ({ name, section }: LineRef): string => `${keyOf(name)}|${sectionKey(section)}`;
export const sellerKey = (line: LineRef, seller: string): string => `${contextKey(line)}|${seller}`;

/** A row of the catalog's product search. */
export const hitRef = ({ product, vendor }: { product: { name: string; section?: string | null }; vendor: { id: string } }): LineRef => ({
  name: product.name,
  section: product.section,
  sellers: [vendor.id],
});

/** The sellers a line of a place's own menu may be filed under: its app branches, then the place itself. */
export const placeSellers = (place: { id: string; vendorIds: readonly string[] }): string[] => [...place.vendorIds, `carta:${place.id}`];

/** A row of the search of places' own menus, or of the dishes they name. */
export const placeRef = (line: { name: string; section?: string | null }, place: { id: string; vendorIds: readonly string[] } | null | undefined): LineRef => ({
  name: line.name,
  section: line.section,
  sellers: place ? placeSellers(place) : [],
});

/** What lines.json says of a line; undefined when its name is enough. */
export function labelOfLine(lines: Lines, line: LineRef): Classification | undefined {
  for (const seller of line.sellers ?? []) {
    const label = lines.labels[sellerKey(line, seller)];
    if (label) return label;
  }
  return lines.labels[contextKey(line)];
}

/** True while the line still says the price that was found wrong; a new price is a new reading. */
export function isPriceHeld(lines: Lines, line: LineRef, price: number | null): boolean {
  return price !== null && (line.sellers ?? []).some((seller) => lines.held[sellerKey(line, seller)] === price);
}

/** Two labels that lead to the same page. */
export const sameDish = (a: string | null, b: string | null): boolean => a === b || (a !== null && b !== null && slugify(a) === slugify(b));
