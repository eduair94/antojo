import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { ChipList } from '@/components/layout/chip-list';
import { Notice, PageHeader, SectionHeading } from '@/components/layout/page-header';
import { PlaceList } from '@/components/place/place-list';
import { Button } from '@/components/ui/button';
import { cities, searchPlaces } from '@/lib/catalog';
import { cityPlaces } from '@/lib/city-places';
import { attempt } from '@/lib/data';
import { count } from '@/lib/format';
import { keepLastGood } from '@/lib/keep-last-good';
import { directoryHref, kindChipHref, kindInfo, placePath } from '@/lib/places';
import { describe, fitTitle, pageMetadata } from '@/lib/seo';
import { MIN_DECK } from '@/lib/preview';
import { DeckButton } from '@/components/preview/deck-button';
import { ItemListLd } from '@/components/layout/item-list-ld';

export const revalidate = 1800;

export function generateStaticParams() {
  return [];
}

type Params = Promise<{ ciudad: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const slug = (await params).ciudad;
  const city = await cityPlaces(slug);
  if (!city) return {};
  return pageMetadata({
    title: fitTitle(`Restaurantes en ${city.name}: dónde comer y cómo pedir`, `Restaurantes en ${city.name}: dónde comer`, `Restaurantes en ${city.name}`),
    description: describe(
      `${count(city.facets.total)} restaurantes, parrillas, pizzerías, cafeterías y bares de ${city.name}, con teléfono, horario y puntaje.`,
      'También los que no están en apps de delivery.',
    ),
    path: `/restaurantes/${slug}`,
  });
}

export default async function CityPlacesPage({ params }: { params: Params }) {
  const slug = (await params).ciudad;
  const city = await cityPlaces(slug);
  if (!city) notFound();
  const { facets, name } = city;

  const [best, offApp, menus] = await Promise.all([
    attempt(() => searchPlaces({ city: slug, sort: 'score', limit: 24 })),
    attempt(() => searchPlaces({ city: slug, onApp: false, hasPhone: true, sort: 'score', limit: 12 })),
    attempt(() => cities()),
  ]);
  keepLastGood(best);
  const withPrices = menus.ok && menus.value.items.some((row) => row.city === slug && row.vendorsWithMenu >= 5);
  const offAppCount = facets.total - facets.onPedidosYa;

  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Restaurantes', href: '/restaurantes' },
          { name, href: `/restaurantes/${slug}` },
        ]}
      />
      <ItemListLd
        name={`Restaurantes en ${name}`}
        path={`/restaurantes/${slug}`}
        items={best.ok ? best.value.items.map((place) => ({ name: place.name, path: placePath(place) })) : []}
      />
      <PageHeader
        title={`Restaurantes en ${name}`}
        lede={`${count(facets.total)} lugares para comer en ${name}${city.department && city.department !== name ? ` (${city.department})` : ''} según Google Maps. ${count(offAppCount)} no están en apps de delivery: en cada uno ves cómo pedirle directo.`}
      >
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link href={directoryHref({ city: slug })}>Ver todos y filtrar</Link>
          </Button>
          {withPrices ? (
            <Button variant="outline" asChild>
              <Link href={`/ciudad/${slug}`}>Precios de platos en {name}</Link>
            </Button>
          ) : null}
        </div>
      </PageHeader>

      {facets.kinds.length > 1 ? (
        <ChipList
          className="mb-10"
          label={`Tipos de lugar en ${name}`}
          items={facets.kinds.map((row) => ({ href: kindChipHref(slug, row.kind, row.places), label: kindInfo(row.kind).label, meta: count(row.places) }))}
        />
      ) : null}

      <section aria-labelledby="mejores" className="mb-12">
        <SectionHeading
          id="mejores"
          title={`Los mejor puntuados de ${name}`}
          lede="Puntaje de Google Maps, pesado por la cantidad de opiniones."
          action={best.ok && best.value.items.length >= MIN_DECK ? <DeckButton list="mejores" /> : undefined}
        />
        {best.ok ? (
          <PlaceList places={best.value.items} caption={`Mejor puntuados en ${name}`} name="mejores" />
        ) : (
          <Notice report>No pudimos leer los lugares en este momento. Probá de nuevo en un rato.</Notice>
        )}
      </section>

      {offApp.ok && offApp.value.items.length > 0 ? (
        <section aria-labelledby="directo" className="mb-12">
          <SectionHeading
            id="directo"
            title="Sin app de delivery: pedí por teléfono"
            lede="Lugares que no están en apps de delivery y tienen un teléfono publicado."
            action={
              <Link href={directoryHref({ city: slug, offApp: true })} className="inline-flex min-h-10 items-center text-sm font-medium text-primary underline underline-offset-4">
                Ver los {count(offAppCount)}
              </Link>
            }
          />
          <PlaceList places={offApp.value.items} caption={`Sin app de delivery en ${name}`} />
        </section>
      ) : null}
    </>
  );
}
