import Image from 'next/image';
import type { Dish } from '@/lib/dish';
import { count, price, thumbnail } from '@/lib/format';
import { dishPath } from '@/lib/dish-path';
import { toAsk } from '@/lib/diet-fit';
import { dietParam } from '@/lib/diet-pages';
import { CUISINES, DRINK_TYPES, type DietSlug } from '@/lib/taxonomy/schema';
import { FavoriteButton } from '@/components/favorites/favorite-button';
import { dishId } from '@/lib/favorites';
import { toPreviewDish } from '@/lib/preview';
import { RevealItem } from '@/components/motion/reveal';
import { PreviewLink } from '@/components/preview/preview-link';
import { DishPreviews } from '@/components/preview/previews';
import { cn } from '@/lib/utils';
import { RarityBadge } from './dish-badges';
import { AskChip } from './diet-tags';
import { DishChannels } from './dish-channels';

/** What a card shows; a plain object, so client components (filtered lists) can render cards too. */
export type DishCardData = Pick<
  Dish,
  'slug' | 'name' | 'cuisine' | 'rarity' | 'vendors' | 'unpriced' | 'appVendors' | 'delivers' | 'median' | 'illustration' | 'photos' | 'drinkType'
> &
  Partial<Pick<Dish, 'variants' | 'diets' | 'ask'>>;

/**
 * A dish in a grid: its painted illustration or the first real photo, name,
 * cuisine (kind of drink, for a drink) and nationwide numbers from the last
 * catalog read. On a page about one place pass `zone`: the card then points to
 * the prices there, because a nationwide count under "a 2 km de Pocitos" reads
 * as the count of Pocitos. Inside <DishPreviews> a tap opens the quick view
 * first (components/preview).
 */
export function DishCard({
  dish,
  href,
  zone,
  headingLevel: Heading = 'h3',
  priority = false,
  prefetch,
  diets = [],
}: {
  dish: DishCardData;
  /** The diets its list was asked for: the dish opens with them on, and says which ones its menus do not state. */
  diets?: readonly DietSlug[];
  href?: string;
  zone?: string;
  headingLevel?: 'h2' | 'h3';
  priority?: boolean;
  /** `false` in a row whose dishes change on every visit: their pages are seldom cached, and each one costs catalog reads. */
  prefetch?: false;
}) {
  const photo = dish.photos[0];
  const path = dishPath(dish);
  const image = dish.illustration ?? photo;
  const doubts = toAsk(dish, diets);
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
            referrerPolicy="no-referrer"
            className="size-full object-cover transition-transform duration-300 group-hover/card:scale-105"
          />
        ) : (
          <span className="flex size-full items-center justify-center font-display text-3xl text-muted-foreground/60" aria-hidden="true">
            {dish.name.slice(0, 1)}
          </span>
        )}
        <RarityBadge rarity={dish.rarity} className="absolute bottom-2 left-2 shadow-sm" />
      </div>
      <FavoriteButton
        variant="photo"
        // Above the card's stretched link.
        className="absolute top-1.5 right-1.5 z-1"
        favorite={{ id: dishId(path), kind: 'plato', name: dish.name, href: path, ...(image ? { image } : {}), order: {} }}
      />
      <div className="flex flex-1 flex-col gap-1 p-3">
        <Heading className="text-base leading-snug font-bold">
          <PreviewLink
            previewId={dishId(path)}
            href={href ?? `${path}${dietParam(diets)}`}
            prefetch={prefetch}
            className="after:absolute after:inset-0 focus-visible:underline focus-visible:decoration-2 focus-visible:underline-offset-4 focus-visible:outline-none"
          >
            {dish.name}
          </PreviewLink>
        </Heading>
        {dish.drinkType ? (
          <p className="text-xs text-muted-foreground">{DRINK_TYPES[dish.drinkType]}</p>
        ) : dish.cuisine !== 'internacional' && dish.cuisine !== 'uruguaya' ? (
          <p className="text-xs text-muted-foreground">Cocina {CUISINES[dish.cuisine].toLowerCase()}</p>
        ) : null}
        {dish.variants ? (
          <p className="text-xs text-muted-foreground">
            {count(dish.variants)} {dish.variants === 1 ? 'variante' : 'variantes'}
          </p>
        ) : null}
        {doubts.length > 0 ? <AskChip diets={doubts} className="self-start" /> : null}
        <DishChannels dish={dish} className="mt-auto pt-1" />
        <p className="tabular text-sm text-muted-foreground">
          {zone ? (
            `Precios en ${zone}`
          ) : dish.vendors > 0 ? (
            <>
              {count(dish.vendors)} {dish.vendors === 1 ? 'lugar' : 'lugares'}
              {dish.median != null ? (
                <>
                  {' · '}mediana <strong className="text-foreground">{price(dish.median)}</strong>
                </>
              ) : null}
            </>
          ) : dish.unpriced ? (
            'Sin precio publicado'
          ) : (
            'Precios en la página'
          )}
        </p>
      </div>
    </article>
  );
}

/**
 * Dishes as cards in a grid that wraps. Cards rise in as they scroll into
 * view, except the first `priorityCount`, which load eagerly and render in
 * place. For one sideways row, see <DishRail>.
 */
export function DishGrid({
  dishes,
  headingLevel,
  priorityCount = 0,
  diets,
}: {
  dishes: DishCardData[];
  headingLevel?: 'h2' | 'h3';
  priorityCount?: number;
  /** The diets this list was asked for (see DishCard). */
  diets?: readonly DietSlug[];
}) {
  return (
    <DishPreviews dishes={dishes.map((dish) => toPreviewDish(dish))} diets={diets}>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
        {dishes.map((dish, index) => (
          <RevealItem key={dish.slug} index={index} still={index < priorityCount}>
            <DishCard dish={dish} diets={diets} headingLevel={headingLevel} priority={index < priorityCount} />
          </RevealItem>
        ))}
      </ul>
    </DishPreviews>
  );
}
