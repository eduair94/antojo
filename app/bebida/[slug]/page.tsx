import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { DishView, dishSearchHref } from '@/components/dish/dish-view';
import { ChipList } from '@/components/layout/chip-list';
import { SectionHeading } from '@/components/layout/page-header';
import { NATIONWIDE, dishByCity, dishOffers, dishRows, unpricedPlaces } from '@/lib/data';
import { getDrink, movedDishPath } from '@/lib/dish';
import { drinksPath } from '@/lib/dish-path';
import { cityName, count, price } from '@/lib/format';
import { keepLastGood } from '@/lib/keep-last-good';
import { DRINK_TYPES } from '@/lib/taxonomy/schema';
import { countryNumbers } from '@/lib/dish-facts';
import { missesPlaces } from '@/lib/dish-places';
import { dishMetadata } from '@/lib/dish-seo';

export const revalidate = 1800;

type Params = Promise<{ slug: string }>;

/** Drinks render on first visit, like the classifier's dishes. */
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const drink = getDrink((await params).slug);
  return drink ? dishMetadata(drink, await countryNumbers(drink)) : {};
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
  const unpriced = await unpricedPlaces(drink, NATIONWIDE, rows, offers.ok && offers.value.complete);
  const path = `/bebida/${drink.slug}`;
  const cities = byCity.ok ? byCity.value.groups : [];
  // As on a dish's page: the count of each city would be of the places read only.
  const cut = byCity.ok && (!byCity.value.complete || (offers.ok && missesPlaces(drink, offers.value)));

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
      unpriced={unpriced}
      searchHref={dishSearchHref(drink)}
      inCountry
    >
      {cities.length > 1 ? (
        <section aria-labelledby="ciudades" className="mb-10">
          <SectionHeading id="ciudades" title="En cada ciudad" lede={cut ? undefined : `Cuántos lugares venden ${drink.name.toLowerCase()} y su precio mediano en cada ciudad.`} />
          <ChipList
            items={cities.map((group) => ({
              href: `/buscar?${new URLSearchParams({ q: drink.query, zona: group.city! })}`,
              label: cityName(group.city!),
              meta: cut ? undefined : `${count(group.vendors)} · ${price(group.median)}`,
            }))}
          />
        </section>
      ) : null}
    </DishView>
  );
}
