import Image from 'next/image';
import Link from 'next/link';
import type { Dish } from '@/lib/dish';
import { count, price, thumbnail } from '@/lib/format';
import { CUISINES } from '@/lib/taxonomy/schema';
import { RarityBadge } from './dish-badges';

/**
 * A dish in a grid: its painted illustration or the first real photo, name,
 * cuisine and nationwide numbers from the last catalog read.
 */
export function DishCard({ dish, href, headingLevel: Heading = 'h3', priority = false }: { dish: Dish; href?: string; headingLevel?: 'h2' | 'h3'; priority?: boolean }) {
  const photo = dish.photos[0];
  return (
    <article className="group/card relative flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card transition-shadow hover:shadow-md focus-within:ring-3 focus-within:ring-ring/50">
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
            href={href ?? `/plato/${dish.slug}`}
            className="after:absolute after:inset-0 focus-visible:underline focus-visible:decoration-2 focus-visible:underline-offset-4 focus-visible:outline-none"
          >
            {dish.name}
          </Link>
        </Heading>
        {dish.cuisine !== 'internacional' && dish.cuisine !== 'uruguaya' ? <p className="text-xs text-muted-foreground">Cocina {CUISINES[dish.cuisine].toLowerCase()}</p> : null}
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

export function DishGrid({ dishes, headingLevel, priorityCount = 0 }: { dishes: Dish[]; headingLevel?: 'h2' | 'h3'; priorityCount?: number }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
      {dishes.map((dish, index) => (
        <li key={dish.slug}>
          <DishCard dish={dish} headingLevel={headingLevel} priority={index < priorityCount} />
        </li>
      ))}
    </ul>
  );
}
