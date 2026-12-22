import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { DishView, dishSearchHref } from '@/components/dish/dish-view';
import { ChipList } from '@/components/layout/chip-list';
import { SectionHeading } from '@/components/layout/page-header';
import { NATIONWIDE, dishByCity, dishOffers, dishRows } from '@/lib/data';
import { dishShareImage, getDrink, movedDishPath } from '@/lib/dish';
import { drinksPath } from '@/lib/dish-path';
import { dishNumbers } from '@/lib/dish-places';
import { cityName, count, price } from '@/lib/format';
import { keepLastGood } from '@/lib/keep-last-good';
import { DRINK_TYPES } from '@/lib/taxonomy/schema';

export const revalidate = 1800;

type Params = Promise<{ slug: string }>;

/** Drinks render on first visit, like the classifier's dishes. */
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const drink = getDrink((await params).slug);
  if (!drink) return {};
  const [offers, rows] = await Promise.all([dishOffers(drink, NATIONWIDE), dishRows(drink, NATIONWIDE)]);
  const { places, from } = dishNumbers(offers.ok ? offers.value.summary : null, rows);
  const numbers = places > 0 ? ` ${count(places)} ${places === 1 ? 'lugar' : 'lugares'} en Uruguay, desde ${price(from)}.` : '';
  const image = dishShareImage(drink);
  return {
    title: `${drink.name}: dónde pedir y a qué precio`,
    description: `Dónde pedir ${drink.name.toLowerCase()} en Uruguay, ordenado por precio.${numbers}`,
    alternates: { canonical: `/bebida/${drink.slug}` },
    openGraph: image ? { images: [{ url: image.url, alt: image.alt }] } : undefined,
  };
}

/** A drink: the same view as a dish, nationwide, filed under its kind of drink. */
export default async function DrinkPage({ params }: { params: Params }) {
  const { slug } = await params;
  const drink = getDrink(slug);
  if (!drink?.drinkType) {
    // A drink merged into another one (data/taxonomy/redirects.json) answers 301.
    const moved = movedDishPath(slug);
    if (moved) permanentRedirect(moved);
    notFound();
  }

  const [offers, rows, byCity] = await Promise.all([dishOffers(drink, NATIONWIDE), dishRows(drink, NATIONWIDE), dishByCity(drink)]);
  keepLastGood(offers);
  const path = `/bebida/${drink.slug}`;
  const cities = byCity.ok ? byCity.value : [];

  return (
    <DishView
      dish={drink}
      scope="en Uruguay"
      path={path}
      crumbs={[
        { name: 'Inicio', href: '/' },
        { name: 'Bebidas', href: '/bebidas' },
        { name: DRINK_TYPES[drink.drinkType], href: drinksPath(drink.drinkType) },
        { name: drink.name, href: path },
      ]}
      offers={offers}
      rows={rows}
      searchHref={dishSearchHref(drink)}
    >
      {cities.length > 1 ? (
        <section aria-labelledby="ciudades" className="mb-10">
          <SectionHeading id="ciudades" title="En cada ciudad" lede={`Cuántos lugares venden ${drink.name.toLowerCase()} y su precio mediano en cada ciudad.`} />
          <ChipList
            items={cities.map((group) => ({
              href: `/buscar?${new URLSearchParams({ q: drink.query, zona: group.city! })}`,
              label: cityName(group.city!),
              meta: `${count(group.vendors)} · ${price(group.median)}`,
            }))}
          />
        </section>
      ) : null}
    </DishView>
  );
}
