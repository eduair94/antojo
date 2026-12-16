import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DishExplorer } from '@/components/dish/dish-explorer';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { Notice, PageHeader } from '@/components/layout/page-header';
import { dishesWhere, toExplorer } from '@/lib/dish';
import { count } from '@/lib/format';
import { CUISINES, CUISINE_SLUGS, type CuisineSlug } from '@/lib/taxonomy/schema';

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
  const total = dishesWhere((dish) => dish.cuisine === slug).length;
  return {
    title: `Comida ${CUISINES[slug].toLowerCase()}: dónde comer y precios`,
    description: `${count(total)} platos de cocina ${CUISINES[slug].toLowerCase()} en las cartas de Uruguay, con los lugares ordenados por precio.`,
    alternates: { canonical: `/cocina/${slug}` },
    robots: total > 0 ? undefined : { index: false, follow: true },
  };
}

export default async function CuisinePage({ params }: { params: Params }) {
  const slug = cuisine((await params).slug);
  if (!slug) notFound();
  const dishes = dishesWhere((dish) => dish.cuisine === slug);
  const path = `/cocina/${slug}`;
  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Platos', href: '/platos' },
          { name: `Cocina ${CUISINES[slug].toLowerCase()}`, href: path },
        ]}
      />
      <PageHeader
        title={`Cocina ${CUISINES[slug].toLowerCase()}`}
        lede={`${count(dishes.length)} ${dishes.length === 1 ? 'plato' : 'platos'}, del que más lugares venden al más raro.`}
      />
      {dishes.length > 0 ? (
        <DishExplorer dishes={dishes.map(toExplorer)} fallbackSort={'lugares'} hide={['cocina']} headingLevel="h2" />
      ) : (
        <Notice>Todavía no encontramos platos de esta cocina.</Notice>
      )}
    </>
  );
}
