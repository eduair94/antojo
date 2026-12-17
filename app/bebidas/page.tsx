import type { Metadata } from 'next';
import Link from 'next/link';
import { DishExplorer } from '@/components/dish/dish-explorer';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { Notice, PageHeader } from '@/components/layout/page-header';
import { dishesWhere, toExplorer } from '@/lib/dish';

export const revalidate = 1800;

export const metadata: Metadata = {
  title: 'Bebidas: dónde pedirlas y a qué precio en Uruguay',
  description: 'Gaseosas, jugos, licuados, café, té, cervezas, vinos y tragos de las cartas de Uruguay: cuántos lugares las venden y su precio de mercado.',
  alternates: { canonical: '/bebidas' },
};

/** Every drink with a page, filtered in the browser by kind of drink (?bebida=), rarity and price. */
export default function DrinksPage() {
  const drinks = dishesWhere(() => true, 'bebidas');

  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Bebidas', href: '/bebidas' },
        ]}
      />
      <PageHeader
        title="Bebidas"
        lede={
          <>
            Las bebidas de las cartas de Uruguay, por tipo: de la gaseosa al tannat. Las más raras también están en{' '}
            <Link href="/exoticos?que=bebidas" className="underline underline-offset-4">
              exóticos
            </Link>
            .
          </>
        }
      />

      {drinks.length === 0 ? (
        <Notice>Todavía estamos clasificando las cartas. Volvé en un rato.</Notice>
      ) : (
        <section aria-label="Bebidas">
          <DishExplorer dishes={drinks.map(toExplorer)} fallbackSort="lugares" hide={['cocina', 'cat']} headingLevel="h2" noun="bebidas" />
        </section>
      )}
    </>
  );
}
