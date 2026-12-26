import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DishExplorer } from '@/components/dish/dish-explorer';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { Notice, PageHeader, SectionHeading } from '@/components/layout/page-header';
import { dishesWhere, toExplorer } from '@/lib/dish';
import { count } from '@/lib/format';
import { CUISINES, CUISINE_SLUGS, type CuisineSlug } from '@/lib/taxonomy/schema';
import { describe, fitTitle, pageMetadata } from '@/lib/seo';
import { ItemListLd } from '@/components/layout/item-list-ld';
import { soldMost } from '@/lib/dish-seo';
import { dishPath } from '@/lib/dish-path';
import { ChipList } from '@/components/layout/chip-list';
import { citiesOfCuisine } from '@/lib/city-places';
import { cuisineCityPath } from '@/lib/cuisine-places';

export const revalidate = 1800;
export const dynamicParams = false;

export function generateStaticParams() {
  return CUISINE_SLUGS.map((slug) => ({ slug }));
}

type Params = Promise<{ slug: string }>;

function cuisine(slug: string): CuisineSlug | undefined {
  return CUISINE_SLUGS.includes(slug as CuisineSlug) ? (slug as CuisineSlug) : undefined;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const slug = cuisine((await params).slug);
  if (!slug) return {};
  const dishes = dishesWhere((dish) => dish.cuisine === slug);
  const name = `Comida ${CUISINES[slug].toLowerCase()}`;
  return pageMetadata({
    title: fitTitle(`${name} en Uruguay: dónde comer y precios`, `${name}: dónde comer y precios`),
    description: describe(`${name}: ${count(dishes.length)} platos de las cartas de Uruguay.`, soldMost(dishes), 'Con los lugares ordenados por precio.'),
    path: `/cocina/${slug}`,
    index: dishes.length > 0,
  });
}

export default async function CuisinePage({ params }: { params: Params }) {
  const slug = cuisine((await params).slug);
  if (!slug) notFound();
  const dishes = dishesWhere((dish) => dish.cuisine === slug);
  const path = `/cocina/${slug}`;
  const cities = await citiesOfCuisine(slug);
  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Platos', href: '/platos' },
          { name: `Cocina ${CUISINES[slug].toLowerCase()}`, href: path },
        ]}
      />
      <ItemListLd name={`Comida ${CUISINES[slug].toLowerCase()} en Uruguay`} path={path} items={dishes.map((dish) => ({ name: dish.name, path: dishPath(dish) }))} />
      <PageHeader
        title={`Cocina ${CUISINES[slug].toLowerCase()}`}
        lede={`${count(dishes.length)} ${dishes.length === 1 ? 'plato' : 'platos'}, del que más lugares venden al más raro.`}
      />
      {cities.length > 0 ? (
        <section aria-labelledby="ciudades" className="mb-10">
          <SectionHeading id="ciudades" title="Restaurantes por ciudad" />
          <ChipList items={cities.map((row) => ({ href: cuisineCityPath(slug, row.city), label: row.name, meta: count(row.places) }))} />
        </section>
      ) : null}
      {dishes.length > 0 ? (
        <DishExplorer dishes={dishes.map(toExplorer)} fallbackSort={'lugares'} hide={['cocina']} headingLevel="h2" />
      ) : (
        <Notice>Todavía no encontramos platos de esta cocina.</Notice>
      )}
    </>
  );
}
