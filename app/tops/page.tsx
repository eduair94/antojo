import type { Metadata } from 'next';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { PageHeader } from '@/components/layout/page-header';
import { TopIndexCard } from '@/components/tops/top-index-card';
import { TopMethod } from '@/components/tops/top-method';
import { count } from '@/lib/format';
import { allTops } from '@/lib/tops';

export const revalidate = 86400;

export const metadata: Metadata = {
  title: 'Tops de comida de Uruguay: tier lists según la gente',
  description: 'Las mejores hamburguesas, pizzas, chivitos, empanadas y más de Uruguay, contando miles de opiniones de Internet.',
  alternates: { canonical: '/tops' },
};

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
