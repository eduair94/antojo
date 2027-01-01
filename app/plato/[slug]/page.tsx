import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { cache } from 'react';
import { DishView, dishSearchHref } from '@/components/dish/dish-view';
import { ChipList } from '@/components/layout/chip-list';
import { SectionHeading } from '@/components/layout/page-header';
import { NATIONWIDE, dishByCity, dishOffers, dishRows, thinAreas, unpricedPlaces } from '@/lib/data';
import { curatedDishes, getDish, getDrink, movedDishPath } from '@/lib/dish';
import { cityName, count, price } from '@/lib/format';
import { keepLastGood } from '@/lib/keep-last-good';
import { DEFAULT_ZONE, montevideoBarrios, zoneSlug } from '@/lib/location';
import { countryNumbers, isEveryday } from '@/lib/dish-facts';
import { missesPlaces } from '@/lib/dish-places';
import { dishMetadata } from '@/lib/dish-seo';

export const revalidate = 1800;

const MONTEVIDEO = { city: 'montevideo' };
// Curated dishes are built on demand. Both callers need the same object for
// dishOffers to reuse the nationwide read behind the city list.
const pageDish = cache(getDish);

/** Curated dishes are built ahead; classifier dishes render on first visit. */
export function generateStaticParams() {
  return curatedDishes().map((dish) => ({ slug: dish.slug }));
}

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const dish = pageDish((await params).slug);
  return dish ? dishMetadata(dish, await countryNumbers(dish)) : {};
}

export default async function DishPage({ params }: { params: Params }) {
  const { slug } = await params;
  const dish = pageDish(slug);
  if (!dish) {
    if (getDrink(slug)) permanentRedirect(`/bebida/${slug}`);
    const moved = movedDishPath(slug);
    if (moved) permanentRedirect(moved);
    notFound();
  }

  const local = isEveryday(dish);
  const scope = local ? 'en Montevideo' : 'en Uruguay';
  const location = local ? MONTEVIDEO : NATIONWIDE;
  const [offers, rows, unpriced, byCity, barrios] = await Promise.all([
    dishOffers(dish, location),
    dishRows(dish, location),
    unpricedPlaces(dish, location),
    dishByCity(dish),
    local ? montevideoBarrios() : [],
  ]);
  keepLastGood(offers);
  const path = `/plato/${dish.slug}`;
  const cities = byCity.ok ? byCity.value.groups : [];
  // The count of each city would be of the places read only: often the cheap end.
  const cut = byCity.ok && (!byCity.value.complete || (!local && offers.ok && missesPlaces(dish, offers.value)));
  const thin = await thinAreas(
    dish,
    cities.map((group) => ({ slug: group.city!, location: { city: group.city! } })),
  );

  return (
    <DishView
      dish={dish}
      scope={scope}
      zona={local ? DEFAULT_ZONE : undefined}
      path={path}
      crumbs={[
        { name: 'Inicio', href: '/' },
        { name: 'Platos', href: '/platos' },
        ...(dish.family ? [{ name: dish.family.name, href: `/plato/${dish.family.slug}` }] : []),
        { name: dish.name, href: path },
      ]}
      offers={offers}
      rows={rows}
      unpriced={unpriced}
      searchHref={dishSearchHref(dish, local ? 'montevideo' : undefined)}
      inCountry={!local}
    >
      {cities.length > 1 ? (
        <section aria-labelledby="ciudades" className="mb-10">
          <SectionHeading id="ciudades" title="En cada ciudad" lede={cut ? undefined : `Cuántos lugares venden ${dish.name.toLowerCase()} y su precio mediano en cada ciudad.`} />
          <ChipList
            items={cities.map((group) => ({
              href: `${path}/${group.city}`,
              label: cityName(group.city!),
              thin: thin.has(group.city!),
              meta: cut ? undefined : `${count(group.vendors)} · ${price(group.median)}`,
            }))}
          />
        </section>
      ) : null}

      {barrios.length > 0 ? (
        <section aria-labelledby="barrios" className="mb-10">
          <SectionHeading id="barrios" title="Por barrio de Montevideo" lede="Los lugares a menos de 2 km de cada barrio, con la distancia." />
          <ChipList items={barrios.map((zone) => ({ href: `${path}/${zoneSlug(zone)}`, label: zone.name }))} />
        </section>
      ) : null}
    </DishView>
  );
}
