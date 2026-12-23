import 'server-only';
import { place, searchProducts, vendorMenu } from '../catalog';
import { attempt } from '../data';
import { classify } from '../taxonomy';
import type { CategorySlug } from '../taxonomy/schema';
import { isOfBrand, pickLines, type TopLine } from './menu';
import type { TopEntry } from './schema';

/** Products of the food each place of a ranking sells today, with their price. */

const LINES = 3;
/** Menus read for one place at most: a chain's branches sell the same. */
const TRIES = 2;

async function appLines(id: string): Promise<(TopLine & { popular: boolean })[]> {
  const menu = await attempt(() => vendorMenu(id, { limit: 200 }));
  return menu.ok ? menu.value.items.flatMap(({ name, price, image, mostOrdered }) => (price ? [{ name, price, image, popular: mostOrdered === true }] : [])) : [];
}

async function ownLines(id: string): Promise<TopLine[]> {
  const detail = await attempt(() => place(id));
  return detail.ok
    ? (detail.value.menu?.items ?? []).flatMap(({ name, price, currency, image }) => (currency === 'UYU' && price > 0 ? [{ name, price, image: image ?? null }] : []))
    : [];
}

/** A packaged brand's products, wherever a branch sells them: one per branch, the most relevant first. */
export async function brandLines(name: string, query: string): Promise<TopLine[]> {
  const found = await attempt(() => searchProducts({ q: query, perVendor: 1, limit: 20 }));
  if (!found.ok) return [];
  const lines = found.value.items.flatMap(({ product }) =>
    product.price && isOfBrand(product.name, name) ? [{ name: product.name, price: product.price, image: product.image }] : [],
  );
  return pickLines(lines, [], LINES);
}

/** What a place sells of the food, from its delivery menu or its own; empty when no menu lists it (or none could be read). */
export async function foodLines(entry: Pick<TopEntry, 'vendorIds' | 'placeIds' | 'products'>, categories: readonly CategorySlug[]): Promise<TopLine[]> {
  const reads = [...entry.vendorIds.slice(0, TRIES).map((id) => () => appLines(id)), ...entry.placeIds.slice(0, TRIES).map((id) => () => ownLines(id))];
  for (const read of reads) {
    const lines = (await read()).filter(({ name }) => {
      const label = classify(name);
      return label?.dish != null && categories.includes(label.category);
    });
    if (lines.length > 0)
      return pickLines(
        lines,
        entry.products.map(({ name }) => name),
        LINES,
      );
  }
  return [];
}
