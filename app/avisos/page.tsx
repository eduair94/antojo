import type { Metadata } from 'next';
import { FollowBook } from '@/components/follow/follow-book';
import { FollowTabs } from '@/components/follow/follow-tabs';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { PageHeader } from '@/components/layout/page-header';
import { FOLLOWS_PATH } from '@/lib/follow/ids';
import { zoneOptions } from '@/lib/location';
import { pageMetadata } from '@/lib/seo';

export const revalidate = 1800;

/** Each visitor's own list, filled in the browser: nothing here for a search engine. */
export const metadata: Metadata = pageMetadata({
  title: 'Tus avisos',
  description: 'Seguí un local, una comida o una búsqueda y te avisamos cuando cambia el precio o aparece algo nuevo.',
  path: FOLLOWS_PATH,
  index: false,
  cardOf: '/platos',
});

export default async function FollowsPage() {
  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Avisos', href: FOLLOWS_PATH },
        ]}
      />
      <PageHeader title="Tus avisos" lede="Te contamos cuando cambia algo de lo que seguís." className="mb-5" />
      <FollowTabs current={FOLLOWS_PATH} />
      <FollowBook zones={await zoneOptions()} />
    </>
  );
}
