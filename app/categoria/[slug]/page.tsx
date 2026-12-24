import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DishExplorer } from '@/components/dish/dish-explorer';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { Notice, PageHeader } from '@/components/layout/page-header';
import { dishesWhere, toExplorer } from '@/lib/dish';
import { count } from '@/lib/format';
import { CATEGORIES, CATEGORY_SLUGS, NON_DISH_CATEGORIES, type CategorySlug } from '@/lib/taxonomy/schema';
import { describe, fitTitle, pageMetadata } from '@/lib/seo';
import { ItemListLd } from '@/components/layout/item-list-ld';
import { soldMost } from '@/lib/dish-seo';
import { dishPath } from '@/lib/dish-path';

export const revalidate = 1800;
export const dynamicParams = false;

export function generateStaticParams() {
  return CATEGORY_SLUGS.filter((slug) => !NON_DISH_CATEGORIES.has(slug)).map((slug) => ({ slug }));
}

type Params = Promise<{ slug: string }>;

function category(slug: string): CategorySlug | undefined {
  return CATEGORY_SLUGS.includes(slug as CategorySlug) && !NON_DISH_CATEGORIES.has(slug as CategorySlug) ? (slug as CategorySlug) : undefined;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const slug = category((await params).slug);
  if (!slug) return {};
  const dishes = dishesWhere((dish) => dish.category === slug);
  return pageMetadata({
    title: fitTitle(`${CATEGORIES[slug]} en Uruguay: dónde comer y precios`, `${CATEGORIES[slug]}: dónde comer y precios`),
    description: describe(`${CATEGORIES[slug]}: ${count(dishes.length)} platos de las cartas de Uruguay.`, soldMost(dishes), 'Con los lugares ordenados por precio.'),
    path: `/categoria/${slug}`,
    index: dishes.length > 0,
  });
}

export default async function CategoryPage({ params }: { params: Params }) {
  const slug = category((await params).slug);
  if (!slug) notFound();
  const dishes = dishesWhere((dish) => dish.category === slug);
  const path = `/categoria/${slug}`;
  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Platos', href: '/platos' },
          { name: CATEGORIES[slug], href: path },
        ]}
      />
      <ItemListLd name={`${CATEGORIES[slug]} en Uruguay`} path={path} items={dishes.map((dish) => ({ name: dish.name, path: dishPath(dish) }))} />
      <PageHeader title={CATEGORIES[slug]} lede={`${count(dishes.length)} ${dishes.length === 1 ? 'plato' : 'platos'}, del que más lugares venden al más raro.`} />
      {dishes.length > 0 ? (
        <DishExplorer dishes={dishes.map(toExplorer)} fallbackSort={'lugares'} hide={['cat']} headingLevel="h2" />
      ) : (
        <Notice>Todavía no clasificamos platos de este tipo.</Notice>
      )}
    </>
  );
}
