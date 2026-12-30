'use client';

import { LoadMore } from '@/components/layout/load-more';
import type { DietSlug } from '@/lib/taxonomy/schema';
import { useProgressiveList } from '@/lib/use-progressive-list';
import { DishGrid, type DishCardData } from './dish-card';

const PAGE = 24;

/**
 * A long list of dish cards that grows as the visitor scrolls, so a
 * category with hundreds of dishes stays light on first load.
 */
export function DishCollection({
  dishes,
  priorityCount = 0,
  headingLevel = 'h3',
  diets,
}: {
  dishes: DishCardData[];
  priorityCount?: number;
  /** h2 when the collection sits right under the page title. */
  headingLevel?: 'h2' | 'h3';
  /** The diets this list was asked for (see DishGrid). */
  diets?: readonly DietSlug[];
}) {
  const { shown, more, sentinelRef } = useProgressiveList(dishes.length, { page: PAGE, view: dishes.map((dish) => dish.slug).join(',') });
  return (
    <>
      <DishGrid dishes={dishes.slice(0, shown)} priorityCount={priorityCount} headingLevel={headingLevel} diets={diets} />
      <LoadMore sentinelRef={sentinelRef} shown={shown} total={dishes.length} batch={PAGE} onMore={more} noun="platos" />
    </>
  );
}
