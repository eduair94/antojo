import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect, redirect } from 'next/navigation';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { ChipList } from '@/components/layout/chip-list';
import { Notice, PageHeader, SectionHeading } from '@/components/layout/page-header';
import { DishPrices } from '@/components/place/dish-prices';
import { PlaceList } from '@/components/place/place-list';
import { Button } from '@/components/ui/button';
import { searchPlaces } from '@/lib/catalog';
import { cityKind } from '@/lib/city-places';
import { attempt, dishSummary } from '@/lib/data';
import { getDish } from '@/lib/dish';
import { count } from '@/lib/format';
import { keepLastGood } from '@/lib/keep-last-good';
import { directoryHref, kindChipHref, kindInfo, kindPath, MIN_KIND_PLACES, placePath } from '@/lib/places';
import { describe, fitTitle, pageMetadata } from '@/lib/seo';
import { MIN_DECK } from '@/lib/preview';
import { DeckButton } from '@/components/preview/deck-button';
import { ItemListLd } from '@/components/layout/item-list-ld';

export const revalidate = 1800;

export function generateStaticParams() {
  return [];
}

type Params = Promise<{ ciudad: string; tipo: string }>;

/** Places listed on the page; the filtered directory has the rest. */
const LISTED = 50;

const resolve = async (params: Params) => {
  const { ciudad, tipo } = await params;
  return cityKind(ciudad, tipo);
};

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const found = await resolve(params);
  if (!found) return {};
  const { slug, city, kind, total } = found;
  const heading = `${kind.heading ?? kind.label} en ${city.name}`;
  const places = `${count(total)} ${total === 1 ? 'lugar' : 'lugares'}`;
  return pageMetadata({
    title: fitTitle(`${heading}: ${places} con puntaje y teléfono`, `${heading}: ${places} con teléfono`, `${heading}: ${places}`, heading),
    description: describe(
      `${kind.heading ?? kind.label}${kind.also ? ` y ${kind.also}` : ''} en ${city.name}, de mejor a peor puntaje, con dirección, teléfono, horario y cómo pedirles.`,
      'También los que no están en apps.',
    ),
    path: kindPath(slug, kind.kind),
    index: total >= MIN_KIND_PLACES,
  });
}

/** One kind of place in one city ("Parrillas en Montevideo"): the best rated, what their dishes cost there, and the city's other kinds. */
export default async function CityKindPage({ params }: { params: Params }) {
  const found = await resolve(params);
  if (!found) {
    // Rotiserías were counted as food to take away until 2026-12-28: a city whose only ones were those keeps its old address.
    const { ciudad, tipo } = await params;
    if (tipo === kindInfo('takeaway').slug && (await cityKind(ciudad, kindInfo('rotiseria').slug))) redirect(kindPath(ciudad, 'rotiseria'));
    notFound();
  }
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
      <ItemListLd name={`${heading} en ${city.name}`} path={path} items={places.map((place) => ({ name: place.name, path: placePath(place) }))} />
      <PageHeader
        title={`${heading} en ${city.name}`}
        lede={`${heading}${kind.also ? ` y ${kind.also}` : ''} de ${city.name} según Google Maps: ${count(total)} ${total === 1 ? 'lugar' : 'lugares'}. Abrí uno para ver su teléfono, su horario y cómo pedirle; si tiene carta, con precios.`}
      >
        <Button asChild>
          <Link href={all}>Buscar y filtrar</Link>
        </Button>
      </PageHeader>

      <section aria-labelledby="mejores" className="mb-12">
        <SectionHeading
          id="mejores"
          title="De mejor a peor puntaje"
          lede="Puntaje y opiniones de Google Maps. El orden pesa el puntaje por la cantidad de opiniones."
          action={best.ok && places.length >= MIN_DECK ? <DeckButton list="mejores" /> : undefined}
        />
        {best.ok ? (
          <PlaceList places={places} caption={`${heading} en ${city.name}`} name="mejores" />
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
          <SectionHeading id="otros" title={`Más lugares en ${city.name}`} />
          <ChipList items={otherKinds.map((row) => ({ href: kindChipHref(slug, row.kind, row.places), label: kindInfo(row.kind).label, meta: count(row.places) }))} />
        </section>
      ) : null}
    </>
  );
}
