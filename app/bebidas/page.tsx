import type { Metadata } from 'next';
import Link from 'next/link';
import { DishExplorer } from '@/components/dish/dish-explorer';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { Notice, PageHeader } from '@/components/layout/page-header';
import { allDrinkPages, dishesWhere, toExplorer } from '@/lib/dish';
import { pageMetadata } from '@/lib/seo';
import { ItemListLd } from '@/components/layout/item-list-ld';
import { count } from '@/lib/format';
import { dishPath } from '@/lib/dish-path';

export const revalidate = 1800;

export function generateMetadata(): Metadata {
  return pageMetadata({
    title: 'Bebidas: dónde pedirlas y precios en Uruguay',
    description: `${count(allDrinkPages().length)} bebidas de las cartas de Uruguay, de gaseosas y café a cervezas, vinos y tragos: cuántos lugares las venden y su precio típico.`,
    path: '/bebidas',
  });
}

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
      <ItemListLd name="Bebidas en las cartas de Uruguay" path="/bebidas" items={drinks.map((drink) => ({ name: drink.name, path: dishPath(drink) }))} />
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
