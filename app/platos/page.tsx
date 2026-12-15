import type { Metadata } from 'next';
import { Board, DishBoard } from '@/components/Board';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { JsonLd } from '@/components/JsonLd';
import { dishSummary } from '@/lib/data';
import { CATEGORIES, DISHES } from '@/lib/dishes';
import { absolute } from '@/lib/site';

export const revalidate = 1800;

export const metadata: Metadata = {
  title: 'Todos los platos',
  description: `Los ${DISHES.length} platos del directorio, de la milanesa al chajá: cuántos lugares los venden en Uruguay y su precio de mercado.`,
  alternates: { canonical: '/platos' },
};

export default async function DishesPage() {
  const summaries = await Promise.all(DISHES.map((dish) => dishSummary(dish)));
  const bySlug = new Map(DISHES.map((dish, index) => [dish.slug, summaries[index]]));

  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Platos', href: '/platos' },
        ]}
      />
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          name: 'Platos del directorio',
          itemListElement: DISHES.map((dish, index) => ({ '@type': 'ListItem', position: index + 1, name: dish.name, url: absolute(`/plato/${dish.slug}`) })),
        }}
      />
      <div className="page">
        <Board aria-labelledby="titulo">
          <h1 id="titulo" className="board-title">
            Todos los platos
          </h1>
          <p className="board-intro">Cada cartel lleva a los lugares que venden ese plato, ordenados por precio. Los números son de todo Uruguay.</p>
        </Board>
        {CATEGORIES.map((category) => {
          const dishes = DISHES.filter((dish) => dish.category === category.slug);
          if (dishes.length === 0) return null;
          return (
            <section key={category.slug} id={category.slug} className="hall-section" aria-labelledby={`cat-${category.slug}`}>
              <h2 id={`cat-${category.slug}`} className="hall-heading">
                {category.name}
              </h2>
              <ul className="stalls">
                {dishes.map((dish) => (
                  <li key={dish.slug}>
                    <DishBoard dish={dish} summary={bySlug.get(dish.slug) ?? null} />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}
