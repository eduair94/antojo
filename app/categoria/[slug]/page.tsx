import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DishExplorer } from '@/components/dish/dish-explorer';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { Notice, PageHeader } from '@/components/layout/page-header';
import { dishesWhere, toExplorer } from '@/lib/dish';
import { count } from '@/lib/format';
import { CATEGORIES, CATEGORY_SLUGS, NON_DISH_CATEGORIES, type CategorySlug } from '@/lib/taxonomy/schema';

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
  const total = dishesWhere((dish) => dish.category === slug).length;
  return {
    title: `${CATEGORIES[slug]}: dónde comer y precios`,
    description: `${count(total)} platos de ${CATEGORIES[slug].toLowerCase()} en las cartas de Uruguay, con los lugares ordenados por precio.`,
    alternates: { canonical: `/categoria/${slug}` },
    robots: total > 0 ? undefined : { index: false, follow: true },
  };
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
      <PageHeader title={CATEGORIES[slug]} lede={`${count(dishes.length)} ${dishes.length === 1 ? 'plato' : 'platos'}, del que más lugares venden al más raro.`} />
      {dishes.length > 0 ? (
        <DishExplorer dishes={dishes.map(toExplorer)} fallbackSort={'lugares'} hide={['cat']} headingLevel="h2" />
      ) : (
        <Notice>Todavía no clasificamos platos de este tipo.</Notice>
      )}
    </>
  );
}
