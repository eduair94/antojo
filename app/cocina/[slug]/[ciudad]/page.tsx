import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { ChipList } from '@/components/layout/chip-list';
import { ItemListLd } from '@/components/layout/item-list-ld';
import { PageHeader, SectionHeading } from '@/components/layout/page-header';
import { DishPrices } from '@/components/place/dish-prices';
import { PlaceList } from '@/components/place/place-list';
import { Button } from '@/components/ui/button';
import { searchPlaces } from '@/lib/catalog';
import { cuisineInCity } from '@/lib/city-places';
import { CUISINE_CATEGORY, CUISINES_WITH_PLACES, cuisineCityPath } from '@/lib/cuisine-places';
import { attempt, dishSummary } from '@/lib/data';
import { dishesWhere } from '@/lib/dish';
import { count } from '@/lib/format';
import { directoryHref, MIN_KIND_PLACES, placePath } from '@/lib/places';
import { describe, fitTitle, pageMetadata } from '@/lib/seo';
import { CUISINES, type CuisineSlug } from '@/lib/taxonomy/schema';

export const revalidate = 1800;

export function generateStaticParams() {
  return [];
}

type Params = Promise<{ slug: string; ciudad: string }>;

/** Dishes of the cuisine whose price in the city is shown. Each is one to eight catalog reads; the curated ones take two. */
const PRICED = 4;

async function resolve(params: Params) {
  const { slug, ciudad } = await params;
  if (!Object.hasOwn(CUISINES, slug)) return null;
  const cuisine = slug as CuisineSlug;
  const found = await cuisineInCity(cuisine, ciudad);
  return found ? { cuisine, ciudad, ...found } : null;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const found = await resolve(params);
  if (!found) return {};
  const { cuisine, ciudad, city, places } = found;
  const heading = `Comida ${CUISINES[cuisine].toLowerCase()} en ${city.name}`;
  return pageMetadata({
    title: fitTitle(`${heading}: dónde comer y precios`, `${heading}: dónde comer`, heading),
    description: describe(
      `${count(places.total)} ${places.total === 1 ? 'restaurante' : 'restaurantes'} de comida ${CUISINES[cuisine].toLowerCase()} en ${city.name}, de mejor a peor puntaje, con teléfono y horario.`,
      'Y cuánto cuestan los platos.',
    ),
    path: cuisineCityPath(cuisine, ciudad),
    index: places.total >= MIN_KIND_PLACES,
  });
}

/** The restaurants of one cuisine in one city, what its dishes cost there, and the city's other cuisines. */
export default async function CuisineInCityPage({ params }: { params: Params }) {
  const found = await resolve(params);
  if (!found) notFound();
  const { cuisine, ciudad, city, places } = found;
  const path = cuisineCityPath(cuisine, ciudad);
  const name = CUISINES[cuisine].toLowerCase();
  const heading = `Comida ${name} en ${city.name}`;
  const dishes = dishesWhere((dish) => dish.cuisine === cuisine && !dish.byUnit)
    .sort((a, b) => Number(b.curated) - Number(a.curated))
    .slice(0, PRICED);
  const [prices, others] = await Promise.all([
    Promise.all(dishes.map(async (dish) => ({ dish, summary: await dishSummary(dish, { city: ciudad }) }))),
    Promise.all(
      CUISINES_WITH_PLACES.filter((other) => other !== cuisine).map(async (other) => {
        const answer = await attempt(() => searchPlaces({ city: ciudad, category: CUISINE_CATEGORY[other], limit: 1 }));
        return { other, total: answer.ok ? answer.value.total : 0 };
      }),
    ),
  ]);
  const otherCuisines = others.filter(({ total }) => total >= MIN_KIND_PLACES).sort((a, b) => b.total - a.total);

  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: `Cocina ${name}`, href: `/cocina/${cuisine}` },
          { name: city.name, href: path },
        ]}
      />
      <ItemListLd name={heading} path={path} items={places.items.map((place) => ({ name: place.name, path: placePath(place) }))} />
      <PageHeader
        title={heading}
        lede={`${count(places.total)} ${places.total === 1 ? 'lugar que Google Maps clasifica' : 'lugares que Google Maps clasifica'} como restaurante de esa cocina. Abrí uno para ver su teléfono, su horario y cómo pedirle; si tiene carta, con precios.`}
      />

      <section aria-labelledby="mejores" className="mb-12">
        <SectionHeading id="mejores" title="De mejor a peor puntaje" lede="Puntaje y opiniones de Google Maps. El orden pesa el puntaje por la cantidad de opiniones." />
        <PlaceList places={places.items} caption={heading} />
        {places.total > places.items.length ? (
          <Button variant="outline" className="mt-4" asChild>
            <Link href={directoryHref({ city: ciudad, q: CUISINE_CATEGORY[cuisine] })}>Ver los {count(places.total)} lugares</Link>
          </Button>
        ) : null}
      </section>

      <DishPrices city={{ slug: ciudad, name: city.name }} prices={prices} />

      <section aria-labelledby="otras" className="mb-12">
        <SectionHeading id="otras" title="Seguir buscando" />
        <ChipList
          items={[
            { href: `/cocina/${cuisine}`, label: `Platos de la cocina ${name}` },
            ...otherCuisines.map(({ other, total }) => ({ href: cuisineCityPath(other, ciudad), label: `Comida ${CUISINES[other].toLowerCase()}`, meta: count(total) })),
            { href: `/restaurantes/${ciudad}`, label: `Restaurantes en ${city.name}` },
          ]}
        />
      </section>
    </>
  );
}
