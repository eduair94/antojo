import 'server-only';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TOP_FOODS, type TopFood } from './foods';
import type { TopEntry, TopList, TopsData } from './schema';

/** The rankings in data/tops/tops.json, read once per server process (next.config.ts ships the file with every route). */

export interface Top extends TopFood {
  list: TopList;
}

let cache: { updated: string; tops: Top[] } | null = null;

function read(): { updated: string; tops: Top[] } {
  if (!cache) {
    const { updated, lists } = JSON.parse(readFileSync(join(process.cwd(), 'data', 'tops', 'tops.json'), 'utf8')) as TopsData;
    // The most talked about first, as the file has them.
    cache = { updated, tops: lists.flatMap((list) => TOP_FOODS.filter(({ food }) => food === list.food).map((food) => ({ ...food, list }))) };
  }
  return cache;
}

export const allTops = (): Top[] => read().tops;
export const topsUpdated = (): string => read().updated;
export const topBySlug = (slug: string): Top | undefined => read().tops.find((top) => top.slug === slug);
export const topPath = ({ slug }: Pick<TopFood, 'slug'>, entry?: Pick<TopEntry, 'slug'>): string => `/tops/${slug}${entry ? `#${entry.slug}` : ''}`;

/** The ranking a dish page points to: the one about that dish, or about its category. */
export function topOfDish(dish: { slug: string; category: string }): Top | undefined {
  const { tops } = read();
  return tops.find((top) => top.dish === dish.slug) ?? tops.find((top) => top.dish && top.categories.length === 1 && top.categories[0] === dish.category);
}

export interface Placing {
  top: Top;
  entry: TopEntry;
  position: number;
}

/** The rankings a place or a branch is in, the best placed first. */
export function placings({ placeId, vendorIds = [] }: { placeId?: string; vendorIds?: readonly string[] }): Placing[] {
  return read()
    .tops.flatMap((top) => {
      const index = top.list.entries.findIndex((entry) => (placeId && entry.placeIds.includes(placeId)) || vendorIds.some((id) => entry.vendorIds.includes(id)));
      return index < 0 ? [] : [{ top, entry: top.list.entries[index], position: index + 1 }];
    })
    .sort((a, b) => a.position - b.position);
}
