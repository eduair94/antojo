import Image from 'next/image';
import Link from 'next/link';
import type { Dish } from '@/lib/dish';
import { count, price, thumbnail } from '@/lib/format';
import { dishPath } from '@/lib/dish-path';
import { CUISINES, DRINK_TYPES } from '@/lib/taxonomy/schema';
import { RevealItem } from '@/components/motion/reveal';
import { cn } from '@/lib/utils';
import { RarityBadge } from './dish-badges';

/** What a card shows; a plain object, so client components (filtered lists) can render cards too. */
export type DishCardData = Pick<Dish, 'slug' | 'name' | 'cuisine' | 'rarity' | 'vendors' | 'median' | 'illustration' | 'photos' | 'drinkType'>;

/**
 * A dish in a grid: its painted illustration or the first real photo, name,
 * cuisine (kind of drink, for a drink) and nationwide numbers from the last
 * catalog read.
 */
export function DishCard({ dish, href, headingLevel: Heading = 'h3', priority = false }: { dish: DishCardData; href?: string; headingLevel?: 'h2' | 'h3'; priority?: boolean }) {
  const photo = dish.photos[0];
  return (
    <article className="group/card relative flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card transition-[box-shadow,translate] duration-200 hover:-translate-y-0.5 hover:shadow-md focus-within:ring-3 focus-within:ring-ring/50 active:translate-y-0">
      <div className="relative aspect-[4/3] overflow-hidden bg-muted">
        {dish.illustration ? (
          <Image
            src={dish.illustration}
            alt=""
            fill
            sizes="(min-width: 1024px) 22vw, (min-width: 640px) 30vw, 46vw"
            className="object-cover transition-transform duration-300 group-hover/card:scale-105"
            priority={priority}
          />
        ) : photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={thumbnail(photo, 320)}
            alt=""
            loading={priority ? 'eager' : 'lazy'}
            className="size-full object-cover transition-transform duration-300 group-hover/card:scale-105"
          />
        ) : (
          <span className="flex size-full items-center justify-center font-display text-3xl text-muted-foreground/60" aria-hidden="true">
            {dish.name.slice(0, 1)}
          </span>
        )}
        <RarityBadge rarity={dish.rarity} className="absolute top-2 left-2 shadow-sm" />
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <Heading className="text-base leading-snug font-bold">
          <Link
            href={href ?? dishPath(dish)}
            className="after:absolute after:inset-0 focus-visible:underline focus-visible:decoration-2 focus-visible:underline-offset-4 focus-visible:outline-none"
          >
            {dish.name}
          </Link>
        </Heading>
        {dish.drinkType ? (
          <p className="text-xs text-muted-foreground">{DRINK_TYPES[dish.drinkType]}</p>
        ) : dish.cuisine !== 'internacional' && dish.cuisine !== 'uruguaya' ? (
          <p className="text-xs text-muted-foreground">Cocina {CUISINES[dish.cuisine].toLowerCase()}</p>
        ) : null}
        <p className="tabular mt-auto pt-1 text-sm text-muted-foreground">
          {dish.vendors > 0 ? (
            <>
              {count(dish.vendors)} {dish.vendors === 1 ? 'lugar' : 'lugares'}
              {dish.median != null ? (
                <>
                  {' · '}mediana <strong className="text-foreground">{price(dish.median)}</strong>
                </>
              ) : null}
            </>
          ) : (
            'Precios en la página'
          )}
        </p>
      </div>
    </article>
  );
}

/**
 * Dishes as cards. `grid` wraps; `rail` is one row that scrolls sideways on
 * phones and tablets (like the delivery apps' shelves) and becomes a grid on
 * large screens. Cards rise in as they scroll into view, except the first
 * `priorityCount`, which load eagerly and render in place.
 */
export function DishGrid({
  dishes,
  headingLevel,
  priorityCount = 0,
  layout = 'grid',
}: {
  dishes: DishCardData[];
  headingLevel?: 'h2' | 'h3';
  priorityCount?: number;
  layout?: 'grid' | 'rail';
}) {
  const rail = layout === 'rail';
  return (
    <ul
      className={cn(
        rail
          ? 'no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto overflow-y-hidden overscroll-x-contain scroll-px-4 px-4 pb-2 sm:mx-0 sm:scroll-px-0 sm:px-0 lg:grid lg:grid-cols-4 lg:gap-4 lg:overflow-visible lg:pb-0'
          : 'grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4',
      )}
    >
      {dishes.map((dish, index) => (
        <RevealItem
          key={dish.slug}
          index={index}
          still={index < priorityCount}
          className={rail ? 'w-[44vw] max-w-60 shrink-0 snap-start sm:w-56 lg:w-auto lg:max-w-none' : undefined}
        >
          <DishCard dish={dish} headingLevel={headingLevel} priority={index < priorityCount} />
        </RevealItem>
      ))}
    </ul>
  );
}
