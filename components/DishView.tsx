import Link from 'next/link';
import { Board, DishBanner, DishBoard, DishPicture } from './Board';
import { Breadcrumbs } from './Breadcrumbs';
import { JsonLd } from './JsonLd';
import { PriceLadder } from './PriceLadder';
import type { Location, PriceSummary, ProductHit, ProductSearch } from '@/lib/catalog';
import { dishSummary, onlyPriced, type Result } from '@/lib/data';
import { DISHES, categoryName, type Dish } from '@/lib/dishes';
import { absolute } from '@/lib/site';

interface Props {
  dish: Dish;
  /** Place shown in the heading ("Pocitos, Montevideo"); omitted on the dish's main page. */
  place?: string;
  /** Scope phrase for the data band: "en Montevideo", "a 2 km de Pocitos". */
  scope: string;
  path: string;
  crumbs: { name: string; href: string }[];
  summary: PriceSummary | null;
  ladder: Result<ProductSearch>;
  ladderCaption: string;
  /** Query string that opens the same search on /buscar with filters. */
  searchHref: string;
  children?: React.ReactNode;
}

/** Board for a dish in one place: banner with its numbers, the painted plate and the price ladder. */
export async function DishView({ dish, place, scope, path, crumbs, summary, ladder, ladderCaption, searchHref, children }: Props) {
  const hits: ProductHit[] = ladder.ok ? onlyPriced(ladder.value.items) : [];
  const siblings = DISHES.filter((other) => other.category === dish.category && other.slug !== dish.slug).slice(0, 4);
  const siblingSummaries = await Promise.all(siblings.map((other) => dishSummary(other)));

  return (
    <>
      <Breadcrumbs items={crumbs} />
      {hits.length > 0 ? (
        <JsonLd
          data={{
            '@context': 'https://schema.org',
            '@type': 'ItemList',
            name: ladderCaption,
            url: absolute(path),
            itemListElement: hits.map((hit, index) => ({
              '@type': 'ListItem',
              position: index + 1,
              item: {
                '@type': 'Restaurant',
                name: hit.vendor.name ?? 'Local',
                url: absolute(`/local/${hit.vendor.id}`),
                ...(hit.vendor.address?.street ? { address: { '@type': 'PostalAddress', streetAddress: hit.vendor.address.street, addressCountry: 'UY' } } : {}),
              },
            })),
          }}
        />
      ) : null}
      <div className="page">
        <Board>
          <DishBanner name={dish.name} place={place} as="h1" summary={summary} scope={scope} />
          <p className="board-intro">{dish.summary}</p>
          <div className="board-grid">
            <DishPicture dish={dish} priority />
            <div>
              {hits.length > 0 ? (
                <PriceLadder hits={hits} caption={ladderCaption} photos />
              ) : (
                <p className="notice">{ladder.ok ? `Todavía no vimos ${dish.name.toLowerCase()} con precio ${scope}.` : ladder.error}</p>
              )}
              <div className="board-foot">
                <span>Del más barato al más caro. Precios de las cartas online, pueden cambiar.</span>
                <Link href={searchHref}>Filtrar y ver más</Link>
              </div>
            </div>
          </div>
        </Board>

        {children}

        {siblings.length > 0 ? (
          <section className="hall-section" aria-labelledby="parecidos">
            <h2 id="parecidos" className="hall-heading">
              Más de {categoryName(dish.category).toLowerCase()}
            </h2>
            <ul className="stalls">
              {siblings.map((other, index) => (
                <li key={other.slug}>
                  <DishBoard dish={other} summary={siblingSummaries[index]} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </>
  );
}

export function dishLocationQuery(dish: Dish, location: Location & { zona?: string }): string {
  const params = new URLSearchParams({ q: dish.query });
  if (location.zona) params.set('zona', location.zona);
  return `/buscar?${params.toString()}`;
}
