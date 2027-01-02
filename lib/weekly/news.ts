import 'server-only';
import { priceChanges, vendorMenu, type PriceChange } from '../catalog';
import { attempt, type Result } from '../attempt';
import { addedLines, neverSeen } from './pick';
import type { NewLine } from './schema';

/** What /novedades reads from the catalog. */

/** The newest changes of a kind: one or two days of them. */
const PAGES = [1, 2, 3];

const newestChanges = async (kind: PriceChange['kind']): Promise<PriceChange[]> =>
  (await Promise.all(PAGES.map((page) => priceChanges({ kind, sort: 'newest', limit: 100, page })))).flatMap(({ items }) => items);

export const newestMoves = (): Promise<Result<PriceChange[]>> => attempt(() => newestChanges('price'));

/** The newest lines no menu had before. Each candidate asks its menu when we first saw it: 45 small reads, 2 s together. */
export const newestLines = (): Promise<Result<NewLine[]>> =>
  attempt(async () => {
    const lines = addedLines(await newestChanges('added'));
    const menus = await Promise.all(lines.map(({ vendorId, product }) => attempt(() => vendorMenu(vendorId, { q: product, limit: 50 }))));
    if (lines.length > 0 && menus.every((menu) => !menu.ok)) throw new Error('no menu answered');
    return neverSeen(lines.map((line, index) => ({ ...line, found: inMenu(menus[index], line.productId) })));
  });

function inMenu(menu: Result<Awaited<ReturnType<typeof vendorMenu>>>, productId: string) {
  return (menu.ok && menu.value.items.find(({ id }) => id === productId)) || null;
}
