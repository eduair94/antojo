import type { Metadata } from 'next';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { PageHeader } from '@/components/layout/page-header';
import { ListOrdered } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { TopIndexCard } from '@/components/tops/top-index-card';
import { TopMethod } from '@/components/tops/top-method';
import { count } from '@/lib/format';
import { OWN_TOPS_PATH } from '@/lib/own-tops';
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
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button variant="outline" asChild>
            <Link href={OWN_TOPS_PATH}>
              <ListOrdered aria-hidden="true" />
              Mis tops
            </Link>
          </Button>
          <p className="text-sm text-muted-foreground">Marcá los que probaste, armá tu ranking y compartilo.</p>
        </div>
      </PageHeader>

      <ul className="mb-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tops.map((top, index) => (
          <li key={top.slug}>
            <TopIndexCard top={top} priority={index < 2} />
          </li>
        ))}
      </ul>

      <TopMethod wide />
    </>
  );
}
