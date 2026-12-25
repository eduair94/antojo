import 'server-only';
import { cache } from 'react';
import { fullMenu, vendorsWithMenu, type Vendor } from './catalog';
import { chainBySlug, chainMenu, chainOf, menusToCompare, type Chain, type ChainLine } from './chains';
import { attempt, type Result } from './data';

/** Branch menus a chain page compares: enough to tell what is usual, few enough for the first visitor not to wait. */
const MENUS_READ = 8;

/** A chain's branches with a menu. One request: no chain has more than 100. Catalog outages propagate. */
async function branchesOf(chain: Chain): Promise<Vendor[]> {
  const { items } = await vendorsWithMenu({ q: chain.query, limit: 100 });
  return items.filter((branch) => chainOf(branch.name) === chain);
}

/** The chain of a /cadena slug and its branches, or null when there is no such chain. */
export const loadChain = cache(async (slug: string): Promise<{ chain: Chain; branches: Vendor[] } | null> => {
  const chain = chainBySlug(slug);
  return chain ? { chain, branches: await branchesOf(chain) } : null;
});

/** The chain's menu out of the menus of some of its branches; fails when most of them could not be read: one branch's menu is not the chain's. */
export async function loadChainMenu(branches: readonly Vendor[]): Promise<Result<{ lines: ChainLine[]; read: number; oldest: string | null }>> {
  const compared = menusToCompare(branches, MENUS_READ);
  const menus = await Promise.all(compared.map((branch) => attempt(() => fullMenu(branch.id))));
  const read = menus.flatMap((menu) => (menu.ok && menu.value.items.length > 0 ? [menu.value] : []));
  const failed = menus.find((menu) => !menu.ok);
  if (failed && read.length < compared.length / 2) return failed;
  const dates = read.flatMap(({ observedAt }) => (observedAt ? [observedAt] : [])).sort((a, b) => a.localeCompare(b));
  return { ok: true, value: { lines: chainMenu(read.map(({ items }) => items)), read: read.length, oldest: dates[0] ?? null } };
}
