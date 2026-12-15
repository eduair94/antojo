import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DishView, dishLocationQuery } from '@/components/DishView';
import { dishByCity, dishLadder, dishSummary } from '@/lib/data';
import { DISHES, dishBySlug, dishImage } from '@/lib/dishes';
import { count, cityName, price } from '@/lib/format';
import { montevideoBarrios, zoneSlug } from '@/lib/location';

export const revalidate = 1800;

const MONTEVIDEO = { city: 'montevideo' };

export function generateStaticParams() {
  return DISHES.map((dish) => ({ slug: dish.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const dish = dishBySlug((await params).slug);
  if (!dish) return {};
  const summary = await dishSummary(dish);
  const numbers = summary && summary.vendors > 0 ? ` ${count(summary.vendors)} lugares en Uruguay, desde ${price(summary.min)}.` : '';
  return {
    title: `${dish.name}: dónde comer y a qué precio`,
    description: `Dónde comer ${dish.name.toLowerCase()} en Montevideo y Uruguay, ordenado por precio.${numbers}`,
    alternates: { canonical: `/plato/${dish.slug}` },
    openGraph: { images: [{ url: dishImage(dish.slug), width: 800, height: 620, alt: `${dish.name}, imagen ilustrativa` }] },
  };
}

export default async function DishPage({ params }: { params: Promise<{ slug: string }> }) {
  const dish = dishBySlug((await params).slug);
  if (!dish) notFound();

  const [summary, ladder, byCity, barrios] = await Promise.all([dishSummary(dish, MONTEVIDEO), dishLadder(dish, MONTEVIDEO, 10), dishByCity(dish), montevideoBarrios()]);
  const path = `/plato/${dish.slug}`;

  return (
    <DishView
      dish={dish}
      scope="en Montevideo"
      path={path}
      crumbs={[
        { name: 'Inicio', href: '/' },
        { name: 'Platos', href: '/platos' },
        { name: dish.name, href: path },
      ]}
      summary={summary}
      ladder={ladder}
      ladderCaption={`Dónde comer ${dish.name.toLowerCase()} en Montevideo, del más barato al más caro`}
      searchHref={dishLocationQuery(dish, { zona: 'montevideo' })}
    >
      {byCity.ok && byCity.value.length > 1 ? (
        <section className="hall-section" aria-labelledby="ciudades">
          <h2 id="ciudades" className="hall-heading">
            En cada ciudad
          </h2>
          <p className="hall-lede">Cuántos lugares venden {dish.name.toLowerCase()} y cuánto cuesta en cada ciudad del país.</p>
          <ul className="enamel-list">
            {byCity.value.map((group) => (
              <li key={group.city}>
                <Link href={`${path}/${group.city}`}>{cityName(group.city)}</Link>
                <span className="figure tabular">{price(group.median)}</span>
                <span className="meta tabular">
                  {count(group.vendors)} {group.vendors === 1 ? 'lugar' : 'lugares'} · desde {price(group.min)} · mediana {price(group.median)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {barrios.length > 0 ? (
        <section className="hall-section" aria-labelledby="barrios">
          <h2 id="barrios" className="hall-heading">
            Por barrio de Montevideo
          </h2>
          <p className="hall-lede">Los lugares a menos de 2 km de cada barrio, con la distancia.</p>
          <ul className="chip-list">
            {barrios.map((zone) => (
              <li key={zone.id}>
                <Link href={`${path}/${zoneSlug(zone)}`}>{zone.name}</Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </DishView>
  );
}
