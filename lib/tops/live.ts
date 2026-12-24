import 'server-only';
import { CatalogError, place, searchProducts, vendorMenu } from '../catalog';
import { classify } from '../taxonomy';
import { isLineOf, type MenuText } from './carta';
import type { TopFood } from './foods';
import { isOfBrand, pickLines, type TopLine } from './menu';
import type { TopEntry } from './schema';

/** Products of the food each place of a ranking sells today, with their price. */

const LINES = 3;
/** Menus read for one place at most: a chain's branches sell the same. */
const TRIES = 2;

/** A menu that is no longer there is an empty one; any other failure is the caller's to handle. */
async function lines<T extends TopLine>(work: () => Promise<T[]>): Promise<T[]> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof CatalogError && error.status === 404) return [];
    throw error;
  }
}

const appLines = (id: string) =>
  lines(async () => {
    const { items } = await vendorMenu(id, { limit: 200 });
    return items.flatMap(({ name, section, description, price, image, mostOrdered }) =>
      price ? [{ name, section, description, price, image, popular: mostOrdered === true }] : [],
    );
  });

const ownLines = (id: string) =>
  lines(async () => {
    const { menu } = await place(id);
    return (menu?.items ?? []).flatMap(({ name, section, description, price, currency, image }) =>
      currency === 'UYU' && price > 0 ? [{ name, section, description, price, image: image ?? null }] : [],
    );
  });

/** A packaged brand's products, wherever a branch sells them: one per branch, the most relevant first. */
export async function brandLines(name: string, query: string): Promise<TopLine[]> {
  const { items } = await searchProducts({ q: query, perVendor: 1, limit: 20 });
  const found = items.flatMap(({ product }) => (product.price && isOfBrand(product.name, name) ? [{ name: product.name, price: product.price, image: product.image }] : []));
  return pickLines(found, [], LINES);
}

/** Whether a menu line is the food of a ranking: by its category or, in one made from the menus, by its own rule. */
export function isSold({ food, categories, carta }: Pick<TopFood, 'food' | 'categories' | 'carta'>, line: MenuText): boolean {
  if (carta) return isLineOf(food, line);
  const label = classify(line.name);
  return label?.dish != null && categories.includes(label.category);
}

/**
 * What a place sells of the food, from its delivery menu or its own; empty when
 * no menu lists it. Fails when a menu could not be read and no other has it.
 */
export async function foodLines(entry: Pick<TopEntry, 'vendorIds' | 'placeIds' | 'products'>, top: Pick<TopFood, 'food' | 'categories' | 'carta'>): Promise<TopLine[]> {
  const menus = [...entry.vendorIds.slice(0, TRIES).map((id) => () => appLines(id)), ...entry.placeIds.slice(0, TRIES).map((id) => () => ownLines(id))];
  let failure: unknown;
  for (const menu of menus) {
    try {
      const sold = (await menu()).filter((line) => isSold(top, line));
      if (sold.length > 0)
        return pickLines(
          sold,
          entry.products.map(({ name }) => name),
          LINES,
        );
    } catch (error) {
      failure ??= error;
    }
  }
  if (failure) throw failure;
  return [];
}
