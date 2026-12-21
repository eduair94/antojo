import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { DishView, dishSearchHref } from '@/components/dish/dish-view';
import { ChipList } from '@/components/layout/chip-list';
import { SectionHeading } from '@/components/layout/page-header';
import { NATIONWIDE, dishByCity, dishOffers, dishRows } from '@/lib/data';
import { curatedDishes, dishShareImage, getDish, getDrink, movedDishPath } from '@/lib/dish';
import { cityName, count, price } from '@/lib/format';
import { keepLastGood } from '@/lib/keep-last-good';
import { montevideoBarrios, zoneSlug } from '@/lib/location';

export const revalidate = 1800;

const MONTEVIDEO = { city: 'montevideo' };

/** Curated dishes are built ahead; classifier dishes render on first visit. */
export function generateStaticParams() {
  return curatedDishes().map((dish) => ({ slug: dish.slug }));
}

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const dish = getDish((await params).slug);
  if (!dish) return {};
  const offers = await dishOffers(dish, NATIONWIDE);
  const summary = offers.ok ? offers.value.summary : null;
  const numbers = summary && summary.vendors > 0 ? ` ${count(summary.vendors)} lugares en Uruguay, desde ${price(summary.min)}.` : '';
  const image = dishShareImage(dish);
  return {
    title: `${dish.name}: dónde comer y a qué precio`,
    description: `Dónde comer ${dish.name.toLowerCase()} en Uruguay, ordenado por precio.${numbers}`,
    alternates: { canonical: `/plato/${dish.slug}` },
    openGraph: image ? { images: [{ url: image.url, alt: image.alt }] } : undefined,
  };
}

export default async function DishPage({ params }: { params: Params }) {
  const { slug } = await params;
  const dish = getDish(slug);
  if (!dish) {
    if (getDrink(slug)) permanentRedirect(`/bebida/${slug}`);
    const moved = movedDishPath(slug);
    if (moved) permanentRedirect(moved);
    notFound();
  }

  // Curated dishes are everyday food: Montevideo is the useful default. Rare
  // dishes are sold in a handful of places, so the whole country is shown.
  const local = dish.curated && dish.rarity < 2;
  const scope = local ? 'en Montevideo' : 'en Uruguay';
  const location = local ? MONTEVIDEO : NATIONWIDE;
  const [offers, rows, byCity, barrios] = await Promise.all([dishOffers(dish, location), dishRows(dish, location), dishByCity(dish), local ? montevideoBarrios() : []]);
  keepLastGood(offers);
  const path = `/plato/${dish.slug}`;
  const cities = byCity.ok ? byCity.value : [];

  return (
    <DishView
      dish={dish}
      scope={scope}
      path={path}
      crumbs={[
        { name: 'Inicio', href: '/' },
        { name: 'Platos', href: '/platos' },
        { name: dish.name, href: path },
      ]}
      offers={offers}
      rows={rows}
      searchHref={dishSearchHref(dish, local ? 'montevideo' : undefined)}
    >
      {cities.length > 1 ? (
        <section aria-labelledby="ciudades" className="mb-10">
          <SectionHeading id="ciudades" title="En cada ciudad" lede={`Cuántos lugares venden ${dish.name.toLowerCase()} y su precio mediano en cada ciudad.`} />
          <ChipList
            items={cities.map((group) => ({
              href: `${path}/${group.city}`,
              label: cityName(group.city!),
              meta: `${count(group.vendors)} · ${price(group.median)}`,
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
