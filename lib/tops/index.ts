import 'server-only';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DietSlug } from '../taxonomy/schema';
import { dietOfFood } from './carta';
import { TOP_FOODS, type TopFood } from './foods';
import type { TopEntry, TopList, TopsData, TopView } from './schema';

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
/** The page of a ranking, or of one of its places. Both views have their own: they can be shared. */
export const topPath = ({ slug }: Pick<TopFood, 'slug'>, { view = 'gente', entry }: { view?: TopView; entry?: Pick<TopEntry, 'slug'> } = {}): string =>
  `/tops/${slug}${view === 'fuentes' ? '/todas-las-fuentes' : ''}${entry ? `#${entry.slug}` : ''}`;

/** The ranking a dish page points to: the one about that dish, or about its category. */
export function topOfDish(dish: { slug: string; category: string }): Top | undefined {
  const { tops } = read();
  return (
    tops.find((top) => top.dish === dish.slug || top.carta?.dishes.includes(dish.slug)) ??
    tops.find((top) => top.dish && top.categories.length === 1 && top.categories[0] === dish.category)
  );
}

/** The ranking of the places with something for a diet. */
export const topOfDiet = (diet: DietSlug): Top | undefined => read().tops.find((top) => !top.carta?.ranks && dietOfFood(top.food) === diet);

export interface Placing {
  top: Top;
  view: TopView;
  entry: TopEntry;
  position: number;
}

/** The rankings a place or a branch is in, the best placed first: by what people say or, when that has little of it, by every source. */
export function placings({ placeId, vendorIds = [] }: { placeId?: string; vendorIds?: readonly string[] }): Placing[] {
  const isIt = (entry: TopEntry) => (placeId !== undefined && entry.placeIds.includes(placeId)) || vendorIds.some((id) => entry.vendorIds.includes(id));
  return (
    read()
      // A ranking of dishes places no business.
      .tops.filter((top) => !top.carta?.ranks)
      .flatMap((top) => {
        const found = (['gente', 'fuentes'] as const).flatMap((view): Placing[] => {
          const entries = view === 'gente' ? top.list.entries : (top.list.broad?.entries ?? []);
          const index = entries.findIndex(isIt);
          return index < 0 ? [] : [{ top, view, entry: entries[index], position: index + 1 }];
        });
        return found.find(({ entry }) => entry.tier !== 'C') ?? found[0] ?? [];
      })
      .sort((a, b) => a.position - b.position)
  );
}
