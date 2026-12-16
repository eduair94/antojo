import type { Metadata } from 'next';
import { DishCollection } from '@/components/dish/dish-collection';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { ChipList } from '@/components/layout/chip-list';
import { Notice, PageHeader, SectionHeading } from '@/components/layout/page-header';
import { dishesWhere } from '@/lib/dish';
import { count } from '@/lib/format';
import { CUISINES } from '@/lib/taxonomy/schema';

export const revalidate = 1800;

export const metadata: Metadata = {
  title: 'Comidas exóticas y poco comunes en Uruguay',
  description: 'Platos que casi nadie vende en Uruguay, de cocinas de todo el mundo: dónde comerlos y a qué precio.',
  alternates: { canonical: '/exoticos' },
};

export default function ExoticPage() {
  const exotic = dishesWhere((dish) => dish.rarity === 3);
  const uncommon = dishesWhere((dish) => dish.rarity === 2);
  const cuisines = new Map<string, number>();
  for (const dish of [...exotic, ...uncommon]) if (dish.cuisine !== 'internacional') cuisines.set(dish.cuisine, (cuisines.get(dish.cuisine) ?? 0) + 1);

  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Exóticos', href: '/exoticos' },
        ]}
      />
      <PageHeader
        title="Exóticos y poco comunes"
        lede="Leímos miles de cartas y clasificamos cada plato. Estos son los que casi nadie vende en Uruguay: buenos para salir de la milanesa."
      >
        {cuisines.size > 0 ? (
          <ChipList
            label="Cocinas con platos raros"
            items={[...cuisines]
              .sort((a, b) => b[1] - a[1])
              .map(([slug, total]) => ({ href: `/cocina/${slug}`, label: CUISINES[slug as keyof typeof CUISINES], meta: count(total) }))}
          />
        ) : null}
      </PageHeader>

      {exotic.length + uncommon.length === 0 ? <Notice>Todavía estamos clasificando las cartas. Volvé en un rato.</Notice> : null}

      {exotic.length > 0 ? (
        <section aria-labelledby="exoticos" className="mb-12">
          <SectionHeading id="exoticos" title="Exóticos" lede="Platos que en Uruguay venden muy pocos lugares." />
          <DishCollection dishes={exotic} priorityCount={4} />
        </section>
      ) : null}

      {uncommon.length > 0 ? (
        <section aria-labelledby="poco-comunes" className="mb-12">
          <SectionHeading id="poco-comunes" title="Poco comunes" lede="Se consiguen, pero hay que saber dónde." />
          <DishCollection dishes={uncommon} />
        </section>
      ) : null}
    </>
  );
}
