import type { Metadata } from 'next';
import { FavoriteList } from '@/components/favorites/favorite-list';
import { FollowTabs } from '@/components/follow/follow-tabs';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { PageHeader } from '@/components/layout/page-header';
import { pageMetadata } from '@/lib/seo';

export const revalidate = 1800;

/** Each visitor's own list, filled in the browser: nothing here for a search engine. */
export const metadata: Metadata = pageMetadata({
  title: 'Tus favoritos',
  description: 'Las comidas y los restaurantes que guardaste, con un botón para pedir directo.',
  path: '/favoritos',
  index: false,
  cardOf: '/platos',
});

export default function FavoritesPage() {
  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Favoritos', href: '/favoritos' },
        ]}
      />
      <PageHeader title="Tus favoritos" lede="Pedí lo de siempre en un toque." className="mb-5" />
      <FollowTabs current="/favoritos" />
      <FavoriteList />
    </>
  );
}
