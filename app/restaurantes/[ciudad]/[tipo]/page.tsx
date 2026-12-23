import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { ChipList } from '@/components/layout/chip-list';
import { JsonLd } from '@/components/layout/json-ld';
import { Notice, PageHeader, SectionHeading } from '@/components/layout/page-header';
import { DishPrices } from '@/components/place/dish-prices';
import { PlaceList } from '@/components/place/place-list';
import { Button } from '@/components/ui/button';
import { searchPlaces } from '@/lib/catalog';
import { cityPlaces, type CityPlaces } from '@/lib/city-places';
import { attempt, dishSummary } from '@/lib/data';
import { getDish } from '@/lib/dish';
import { count } from '@/lib/format';
import { keepLastGood } from '@/lib/keep-last-good';
import { directoryHref, kindBySlug, kindChipHref, kindInfo, kindPath, MIN_KIND_PLACES, placePath, type KindInfo } from '@/lib/places';
import { absolute } from '@/lib/site';

export const revalidate = 1800;

export function generateStaticParams() {
  return [];
}

type Params = Promise<{ ciudad: string; tipo: string }>;

/** Places listed on the page; the filtered directory has the rest. */
const LISTED = 50;

/** The city, the kind and how many places of it there are, or null when there is none. */
async function resolve(params: Params): Promise<{ slug: string; city: CityPlaces; kind: KindInfo; total: number } | null> {
  const { ciudad, tipo } = await params;
  const kind = kindBySlug(tipo);
  const city = kind ? await cityPlaces(ciudad) : null;
  const total = city?.facets.kinds.find((row) => row.kind === kind?.kind)?.places ?? 0;
  return kind && city && total > 0 ? { slug: ciudad, city, kind, total } : null;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const found = await resolve(params);
  if (!found) return {};
  const { slug, city, kind, total } = found;
  const heading = kind.heading ?? kind.label;
  return {
    title: `${heading} en ${city.name}: ${count(total)} ${total === 1 ? 'lugar' : 'lugares'} con puntaje y teléfono`,
    description: `${heading}${kind.also ? ` y ${kind.also}` : ''} en ${city.name}, de mejor a peor puntaje en Google Maps, con dirección, teléfono, horario y cómo pedirles. También los que no están en apps de delivery.`,
    alternates: { canonical: kindPath(slug, kind.kind) },
    robots: total >= MIN_KIND_PLACES ? undefined : { index: false, follow: true },
  };
}

/** One kind of place in one city ("Parrillas en Montevideo"): the best rated, what their dishes cost there, and the city's other kinds. */
export default async function CityKindPage({ params }: { params: Params }) {
  const found = await resolve(params);
  if (!found) notFound();
  const { slug, city, kind, total } = found;
  const path = kindPath(slug, kind.kind);
  if (kind.kind === 'restaurant') permanentRedirect(path);

  const heading = kind.heading ?? kind.label;
  const dishes = kind.dishes.map((dish) => getDish(dish)).filter((dish) => dish !== undefined);
  const [best, prices] = await Promise.all([
    attempt(() => searchPlaces({ city: slug, kinds: [kind.kind], sort: 'score', limit: LISTED })),
    Promise.all(dishes.map(async (dish) => ({ dish, summary: await dishSummary(dish, { city: slug }) }))),
  ]);
  keepLastGood(best);
  const places = best.ok ? best.value.items : [];
  const all = directoryHref({ city: slug, kind });
  const otherKinds = city.facets.kinds.filter((row) => row.kind !== kind.kind);

  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Restaurantes', href: '/restaurantes' },
          { name: city.name, href: `/restaurantes/${slug}` },
          { name: kind.label, href: path },
        ]}
      />
      {places.length > 0 ? (
        <JsonLd
          data={{
            '@context': 'https://schema.org',
            '@type': 'ItemList',
            name: `${heading} en ${city.name}`,
            numberOfItems: places.length,
            itemListElement: places.map((place, index) => ({ '@type': 'ListItem', position: index + 1, name: place.name, url: absolute(placePath(place)) })),
          }}
        />
      ) : null}
      <PageHeader
        title={`${heading} en ${city.name}`}
        lede={`${heading}${kind.also ? ` y ${kind.also}` : ''} de ${city.name} según Google Maps: ${count(total)} ${total === 1 ? 'lugar' : 'lugares'}. Abrí uno para ver su teléfono, su horario y cómo pedirle; si tiene carta, con precios.`}
      >
        <Button asChild>
          <Link href={all}>Buscar y filtrar</Link>
        </Button>
      </PageHeader>

      <section aria-labelledby="mejores" className="mb-12">
        <SectionHeading id="mejores" title="De mejor a peor puntaje" lede="Puntaje y opiniones de Google Maps. El orden pesa el puntaje por la cantidad de opiniones." />
        {best.ok ? (
          <PlaceList places={places} caption={`${heading} en ${city.name}`} />
        ) : (
          <Notice report>No pudimos leer los lugares en este momento. Probá de nuevo en un rato.</Notice>
        )}
        {total > places.length && best.ok ? (
          <Button variant="outline" className="mt-4" asChild>
            <Link href={all}>Ver los {count(total)}</Link>
          </Button>
        ) : null}
      </section>

      <DishPrices city={{ slug, name: city.name }} prices={prices} />

      {otherKinds.length > 0 ? (
        <section aria-labelledby="otros" className="mb-12">
          <SectionHeading id="otros" title={`Más lugares para comer en ${city.name}`} />
          <ChipList items={otherKinds.map((row) => ({ href: kindChipHref(slug, row.kind, row.places), label: kindInfo(row.kind).label, meta: count(row.places) }))} />
        </section>
      ) : null}
    </>
  );
}
