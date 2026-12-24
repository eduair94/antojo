import type { Metadata } from 'next';
import { DishExplorer } from '@/components/dish/dish-explorer';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { ChipList } from '@/components/layout/chip-list';
import { Notice, PageHeader, SectionHeading } from '@/components/layout/page-header';
import { dishesWhere, toExplorer } from '@/lib/dish';
import { count } from '@/lib/format';
import { CUISINES } from '@/lib/taxonomy/schema';
import { pageMetadata } from '@/lib/seo';
import { ItemListLd } from '@/components/layout/item-list-ld';
import { dishPath } from '@/lib/dish-path';

export const revalidate = 1800;

export function generateMetadata(): Metadata {
  const rare = dishesWhere((dish) => dish.rarity >= 2, 'todo');
  return pageMetadata({
    title: 'Comida exótica y poco común en Uruguay',
    description: `${count(rare.length)} platos y bebidas que casi nadie vende en Uruguay, de cocinas de todo el mundo: dónde pedirlos y a qué precio.`,
    path: '/exoticos',
  });
}

export default function ExoticPage() {
  const rare = dishesWhere((dish) => dish.rarity >= 2, 'todo');
  const cuisines = new Map<string, number>();
  // Cuisine pages list dishes only.
  for (const dish of rare) if (dish.cuisine !== 'internacional' && !dish.drinkType) cuisines.set(dish.cuisine, (cuisines.get(dish.cuisine) ?? 0) + 1);

  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Exóticos', href: '/exoticos' },
        ]}
      />
      <ItemListLd name="Platos y bebidas poco comunes en Uruguay" path="/exoticos" items={rare.map((dish) => ({ name: dish.name, path: dishPath(dish) }))} />
      <PageHeader title="Exóticos y poco comunes" lede="Lo que casi nadie vende en Uruguay, sacado de miles de cartas. Bueno para salir de la milanesa y la Coca." />

      {rare.length === 0 ? (
        <Notice>Todavía estamos clasificando las cartas. Volvé en un rato.</Notice>
      ) : (
        <section aria-label="Platos y bebidas exóticos y poco comunes">
          <DishExplorer dishes={rare.map(toExplorer)} fallbackSort="rareza" headingLevel="h2" noun="platos y bebidas" />
        </section>
      )}

      {cuisines.size > 0 ? (
        <section aria-labelledby="cocinas" className="mt-12">
          <SectionHeading id="cocinas" title="Todas sus cocinas" lede="Cada cocina con todos sus platos, también los habituales." />
          <ChipList
            items={[...cuisines]
              .sort((a, b) => b[1] - a[1])
              .map(([slug, total]) => ({ href: `/cocina/${slug}`, label: CUISINES[slug as keyof typeof CUISINES], meta: count(total) }))}
          />
        </section>
      ) : null}
    </>
  );
}
