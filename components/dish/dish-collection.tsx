import { ChipList } from '@/components/layout/chip-list';
import type { Dish } from '@/lib/dish';
import { count } from '@/lib/format';
import { DishGrid } from './dish-card';

/**
 * A long list of dishes: the first ones as picture cards, the rest as
 * compact links, so a category with hundreds of dishes stays light.
 */
export function DishCollection({
  dishes,
  cards = 24,
  priorityCount = 0,
  headingLevel = 'h3',
}: {
  dishes: Dish[];
  cards?: number;
  priorityCount?: number;
  /** h2 when the collection sits right under the page title. */
  headingLevel?: 'h2' | 'h3';
}) {
  const rest = dishes.slice(cards);
  return (
    <>
      <DishGrid dishes={dishes.slice(0, cards)} priorityCount={priorityCount} headingLevel={headingLevel} />
      {rest.length > 0 ? (
        <div className="mt-8">
          {headingLevel === 'h2' ? <h2 className="mb-3 text-lg font-bold">Más platos</h2> : <h3 className="mb-3 text-lg font-bold">Más platos</h3>}
          <ChipList items={rest.map((dish) => ({ href: `/plato/${dish.slug}`, label: dish.name, meta: dish.vendors > 0 ? count(dish.vendors) : undefined }))} />
        </div>
      ) : null}
    </>
  );
}
