import type { Metadata } from 'next';
import { ChangeList } from '@/components/dish/change-list';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { Notice, PageHeader, SectionHeading } from '@/components/layout/page-header';
import { priceChanges } from '@/lib/catalog';
import { attempt, comparableChanges } from '@/lib/data';
import { keepLastGood } from '@/lib/keep-last-good';
import { pageMetadata } from '@/lib/seo';

export const revalidate = 1800;

export const metadata: Metadata = pageMetadata({
  title: 'Subas de precio en restaurantes de Uruguay',
  description: 'Qué platos subieron o bajaron en las cartas de restaurantes de Uruguay: el precio anterior, el nuevo, la fecha de cada lectura y en qué local.',
  path: '/subas',
});

const SHOWN = 30;
/** The newest changes, read in a few pages: enough to rank without asking for the whole history. */
const PAGES = [1, 2, 3, 4, 5];

export default async function PriceChangesPage() {
  const pages = await Promise.all(PAGES.map((page) => attempt(() => priceChanges({ kind: 'price', sort: 'newest', limit: 100, page }))));
  keepLastGood(...pages);
  const failed = pages.find((result) => !result.ok);
  const changes = comparableChanges(pages.flatMap((result) => (result.ok ? result.value.items : [])));
  const ups = changes
    .filter((change) => (change.changePct ?? 0) > 0)
    .sort((a, b) => (b.changePct ?? 0) - (a.changePct ?? 0))
    .slice(0, SHOWN);
  const downs = changes
    .filter((change) => (change.changePct ?? 0) < 0)
    .sort((a, b) => (a.changePct ?? 0) - (b.changePct ?? 0))
    .slice(0, SHOWN);
  const nothing = failed && !failed.ok ? failed.error : null;

  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Subas de precio', href: '/subas' },
        ]}
      />
      <PageHeader
        title="Subas y bajas de precio"
        lede="Comparamos el precio de hoy de cada producto con la lectura anterior de la misma carta, con la fecha de las dos. Dejamos afuera los productos de menos de $150 y los saltos de más de 300 %, que casi siempre son otra porción u otro producto con el mismo nombre."
      />
      <div className="grid gap-10 lg:grid-cols-2">
        <section aria-labelledby="suben">
          <SectionHeading id="suben" title="Los que más subieron" />
          {ups.length > 0 ? <ChangeList items={ups} label="Subas de precio" /> : <Notice>{nothing ?? 'Todavía no hay subas comparables para mostrar.'}</Notice>}
        </section>
        <section aria-labelledby="bajan">
          <SectionHeading id="bajan" title="Los que más bajaron" />
          {downs.length > 0 ? <ChangeList items={downs} label="Bajas de precio" /> : <Notice>{nothing ?? 'Todavía no hay bajas comparables para mostrar.'}</Notice>}
        </section>
      </div>
    </>
  );
}
