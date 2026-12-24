import type { Metadata } from 'next';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { PageHeader } from '@/components/layout/page-header';
import { TopIndexCard } from '@/components/tops/top-index-card';
import { TopMethod } from '@/components/tops/top-method';
import { count } from '@/lib/format';
import { allTops, topPath } from '@/lib/tops';
import { pageMetadata } from '@/lib/seo';
import { ItemListLd } from '@/components/layout/item-list-ld';

export const revalidate = 86400;

export function generateMetadata(): Metadata {
  const opinions = allTops().reduce((sum, { list }) => sum + list.opinions, 0);
  return pageMetadata({
    title: 'Los mejores lugares para comer en Uruguay',
    description: `Tier lists de hamburguesas, pizzas, chivitos, empanadas y más en Uruguay, contando ${count(opinions)} opiniones de la gente en Internet, con precios.`,
    path: '/tops',
  });
}

export default function TopsPage() {
  const tops = allTops();
  const opinions = tops.reduce((sum, { list }) => sum + list.opinions, 0);
  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Tops', href: '/tops' },
        ]}
      />
      <ItemListLd name="Tops de comida de Uruguay" path="/tops" items={tops.map((top) => ({ name: `${top.title} de Uruguay`, path: topPath(top) }))} />
      <PageHeader
        title="Los mejores lugares, según la gente"
        lede={`Leímos ${count(opinions)} opiniones de uruguayos en Internet y las contamos: una tier list por comida, con la carta de cada lugar.`}
      />

      <ul className="mb-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tops.map((top, index) => (
          <li key={top.slug}>
            <TopIndexCard top={top} priority={index < 2} />
          </li>
        ))}
      </ul>

      <TopMethod />
    </>
  );
}
