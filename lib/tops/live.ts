import 'server-only';
import { CatalogError, place, searchProducts, vendorMenu } from '../catalog';
import { warnsCoeliacs } from '../taxonomy/diets';
import { classify, dishOfProduct, isDishProduct } from '../taxonomy';
import { dietOfFood, isLineOf, type MenuText } from './carta';
import type { TopFood } from './foods';
import { isOfBrand, pickLines, type TopLine } from './menu';
import type { TopEntry } from './schema';

/** Products of the food each place of a ranking sells today, with their price. */

const LINES = 3;
/** Menus read for one place at most: a chain's branches sell the same. */
const TRIES = 2;

/** A missing menu is empty. A warning rules out the whole place (null), even on a line without a price. */
async function lines<T extends TopLine>(work: () => Promise<T[] | null>): Promise<T[] | null> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof CatalogError && error.status === 404) return [];
    throw error;
  }
}

const appLines = (id: string, food: string) =>
  lines(async () => {
    const { items } = await vendorMenu(id, { limit: 200 });
    if (isUnsafe(food, items)) return null;
    return items.flatMap(({ name, section, description, price, image, mostOrdered }) =>
      price ? [{ name, section, description, price, image, popular: mostOrdered === true }] : [],
    );
  });

const ownLines = (id: string, food: string) =>
  lines(async () => {
    const { menu } = await place(id);
    if (isUnsafe(food, menu?.items ?? [])) return null;
    return (menu?.items ?? []).flatMap(({ name, section, description, price, currency, image }) =>
      currency === 'UYU' && price > 0 ? [{ name, section, description, price, image: image ?? null }] : [],
    );
  });

/** In a gluten-free ranking, a menu that warns people with coeliac disease: it may have started to after the ranking was made. */
const isUnsafe = (food: string, menu: readonly MenuText[]): boolean => dietOfFood(food) === 'sin-tacc' && menu.some(warnsCoeliacs);

/** A packaged brand's products, wherever a branch sells them: one per branch, the most relevant first. */
export async function brandLines(name: string, query: string): Promise<TopLine[]> {
  const { items } = await searchProducts({ q: query, perVendor: 1, limit: 20 });
  const found = items.flatMap(({ product }) => (product.price && isOfBrand(product.name, name) ? [{ name: product.name, price: product.price, image: product.image }] : []));
  return pickLines(found, [], LINES);
}

/** Whether a menu line is the food of a ranking: by its category or, in one made from the menus, by its own rule. */
export function isSold({ food, categories, carta }: Pick<TopFood, 'food' | 'categories' | 'carta'>, line: MenuText): boolean {
  if (carta) return isLineOf(food, line) && (!dietOfFood(food) || isDishProduct(line.name));
  const label = classify(line.name);
  return label?.dish != null && categories.includes(label.category);
}

/** A dish of a ranking of dishes, at the places it names: its cheapest line in each whose menu states the diet. Fails when no menu could be read. */
export async function dishLines(entry: Pick<TopEntry, 'slug' | 'dish'>, top: Pick<TopFood, 'food' | 'categories' | 'carta'>): Promise<TopLine[]> {
  const reads = await Promise.allSettled(
    (entry.dish?.sellers ?? []).map(async ({ name, href, vendorId, placeId }): Promise<TopLine[]> => {
      const menu = vendorId ? await appLines(vendorId, top.food) : placeId ? await ownLines(placeId, top.food) : [];
      if (!menu) return [];
      const sold = menu.filter((line) => {
        const dish = dishOfProduct(line.name);
        return (dish?.slug === entry.slug || dish?.family === entry.slug) && isSold(top, line);
      });
      const [cheapest] = sold.sort((a, b) => a.price - b.price);
      return cheapest ? [{ name: cheapest.name, price: cheapest.price, image: cheapest.image, place: { name, href } }] : [];
    }),
  );
  const failed = reads.find((read) => read.status === 'rejected');
  if (failed && !reads.some((read) => read.status === 'fulfilled')) throw failed.reason;
  return reads.flatMap((read) => (read.status === 'fulfilled' ? read.value : []));
}

/**
 * What a place sells of the food, from its delivery menu or its own; empty when
 * no menu lists it. Gluten-free rankings check all sampled menus for warnings
 * before returning the first match. Other rankings can stop at the first match.
 */
export async function foodLines(entry: Pick<TopEntry, 'vendorIds' | 'placeIds' | 'products'>, top: Pick<TopFood, 'food' | 'categories' | 'carta'>): Promise<TopLine[]> {
  const menus = [...entry.vendorIds.slice(0, TRIES).map((id) => () => appLines(id, top.food)), ...entry.placeIds.slice(0, TRIES).map((id) => () => ownLines(id, top.food))];
  const checkAll = dietOfFood(top.food) === 'sin-tacc';
  let first: TopLine[] = [];
  let failure: unknown;
  for (const menu of menus) {
    try {
      const read = await menu();
      // The same kitchen, or the same owner's: the other menus of the place do not count either.
      if (!read) return [];
      if (first.length) continue;
      const sold = read.filter((line) => isSold(top, line));
      if (!sold.length) continue;
      first = pickLines(
        sold,
        entry.products.map(({ name }) => name),
        LINES,
      );
      if (!checkAll) return first;
    } catch (error) {
      failure ??= error;
    }
  }
  // An unchecked match cannot be shown. A secondary read must not take
  // down the whole ranking just because we now look beyond the first match.
  if (failure && first.length) return [];
  if (failure) throw failure;
  return first;
}
