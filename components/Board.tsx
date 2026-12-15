import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { PriceSummary } from '@/lib/catalog';
import { count, price } from '@/lib/format';
import { dishImage, type Dish } from '@/lib/dishes';

/** The big hand-painted stall board. Its frame is the board plate, sliced so corners keep their ornaments at any height. */
export function Board({
  children,
  as: Tag = 'section',
  className = '',
  ...rest
}: { children: ReactNode; as?: 'section' | 'div' | 'article'; className?: string } & React.HTMLAttributes<HTMLElement>) {
  return (
    <Tag className={`board ${className}`.trim()} {...rest}>
      <div className="board__panel">{children}</div>
    </Tag>
  );
}

/** Green ribbon carrying a dish name and its data band. */
export function DishBanner({ name, place, as: Heading = 'h2', summary, scope }: { name: string; place?: string; as?: 'h1' | 'h2'; summary: PriceSummary | null; scope: string }) {
  return (
    <div className="banner">
      <Heading className="banner__name">
        {name}
        {place ? <span className="banner__place"> en {place}</span> : null}
      </Heading>
      {summary && summary.products > 0 ? (
        <p className="banner__band tabular">
          <span>
            {count(summary.vendors)} {summary.vendors === 1 ? 'lugar' : 'lugares'} {scope}
          </span>
          <span>
            desde <strong>{price(summary.min)}</strong>
          </span>
          <span>
            mediana <strong>{price(summary.median)}</strong>
          </span>
        </p>
      ) : (
        <p className="banner__band">Todavía no lo vimos en cartas {scope}</p>
      )}
    </div>
  );
}

/** Painted reference image of a dish. Always labelled as illustrative. */
export function DishPicture({ dish, priority = false, sizes = '(min-width: 860px) 30vw, 80vw' }: { dish: Pick<Dish, 'slug' | 'name'>; priority?: boolean; sizes?: string }) {
  return (
    <figure className="dish-picture">
      <Image src={dishImage(dish.slug)} alt={`${dish.name}, imagen ilustrativa`} width={800} height={620} sizes={sizes} priority={priority} />
      <figcaption>Imagen ilustrativa</figcaption>
    </figure>
  );
}

/** Small stall board for one dish, linking to its page. */
export function DishBoard({ dish, summary, href, headingLevel: H = 'h3' }: { dish: Dish; summary: PriceSummary | null; href?: string; headingLevel?: 'h2' | 'h3' }) {
  return (
    <article className="stall">
      <Link href={href ?? `/plato/${dish.slug}`} className="stall__link">
        <H className="stall__name">{dish.name}</H>
        <p className="stall__data tabular">
          {summary && summary.vendors > 0 ? (
            <>
              <span>
                {count(summary.vendors)} {summary.vendors === 1 ? 'lugar' : 'lugares'}
              </span>
              <span>
                mediana <strong>{price(summary.median)}</strong>
              </span>
            </>
          ) : (
            <span>Sin precios recientes</span>
          )}
        </p>
        <Image className="stall__img" src={dishImage(dish.slug)} alt="" width={400} height={310} sizes="(min-width: 1180px) 14vw, (min-width: 560px) 30vw, 45vw" />
      </Link>
    </article>
  );
}
