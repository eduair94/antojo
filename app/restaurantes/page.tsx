import { Play, Store } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ChipList } from '@/components/layout/chip-list';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { Notice, PageHeader, SectionHeading } from '@/components/layout/page-header';
import { Pager } from '@/components/layout/pager';
import { PlaceFilters } from '@/components/place/place-filters';
import { PlaceList } from '@/components/place/place-list';
import { Button } from '@/components/ui/button';
import { placeFacets, searchPlaces } from '@/lib/catalog';
import { attempt } from '@/lib/data';
import { cityName, count } from '@/lib/format';
import { directoryHref, directoryQuery, kindInfo, parseDirectorySearch, type DirectorySearch } from '@/lib/places';
import { pageMetadata } from '@/lib/seo';

const PAGE_SIZE = 30;

type Params = Record<string, string | string[] | undefined>;

function title(search: DirectorySearch): string {
  const what = search.kind?.label ?? 'Restaurantes y lugares para comer';
  const where = search.city ? ` en ${cityName(search.city)}` : ' de Uruguay';
  return `${what}${where}`;
}

function filtered(search: DirectorySearch): boolean {
  return Boolean(search.q || search.city || search.kind || search.offApp || search.delivery || search.withMenu || search.withoutMenu || search.sort !== 'score' || search.page > 1);
}

export async function generateMetadata({ searchParams }: { searchParams: Promise<Params> }): Promise<Metadata> {
  const search = parseDirectorySearch(await searchParams);
  return pageMetadata({
    title: filtered(search) ? title(search) : 'Restaurantes de Uruguay: teléfono, horario y menú',
    description: 'Restaurantes, parrillas, pizzerías, cafeterías, bares y heladerías de todo Uruguay, estén o no en apps de delivery: teléfono, horario, dirección y puntaje.',
    path: '/restaurantes',
    // Filtered lists are endless combinations; the city pages are the indexable version.
    index: !filtered(search),
  });
}

export default async function PlacesPage({ searchParams }: { searchParams: Promise<Params> }) {
  const search = parseDirectorySearch(await searchParams);
  const onApp = search.offApp ? false : search.delivery ? true : undefined;
  const [results, facets, country] = await Promise.all([
    attempt(() => searchPlaces(directoryQuery(search, PAGE_SIZE))),
    attempt(() => placeFacets({ city: search.city, onApp })),
    // The city picker lists every city, also while one is chosen.
    search.city ? attempt(() => placeFacets({ onApp })) : null,
  ]);
  const totals = facets.ok ? facets.value : null;
  const cityList = country ?? facets;
  const cityOptions = cityList.ok ? cityList.value.cities : [];
  const pages = results.ok ? Math.min(200, Math.ceil(results.value.total / PAGE_SIZE)) : 0;

  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Restaurantes', href: '/restaurantes' },
        ]}
      />
      <PageHeader
        title={title(search)}
        lede={
          totals && !search.city && !search.offApp && !search.delivery
            ? `${count(totals.total)} lugares para comer en todo el país, según Google Maps. ${count(totals.total - totals.onPedidosYa)} no están en apps de delivery: acá ves cómo pedirles directo. Los que sí están muestran su carta con precios.`
            : 'Lugares para comer según Google Maps, con teléfono, horario y dirección. Los que están en apps de delivery muestran su carta con precios.'
        }
      />

      <div className="mb-6 space-y-3">
        <PlaceFilters search={search} cities={cityOptions} />
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link href="/videos">
              <Play aria-hidden="true" /> Lugares con videos de influencers
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/cadenas">
              <Store aria-hidden="true" /> Cadenas: precios y locales
            </Link>
          </Button>
        </div>
      </div>

      {totals && totals.kinds.length > 1 && !search.kind ? (
        <ChipList
          className="mb-8"
          label="Filtrar por tipo"
          items={totals.kinds.map((row) => ({ href: directoryHref({ ...search, kind: kindInfo(row.kind), page: 1 }), label: kindInfo(row.kind).label, meta: count(row.places) }))}
        />
      ) : null}

      <section aria-labelledby="lugares">
        <SectionHeading
          id="lugares"
          title={results.ok ? `${count(results.value.total)} lugares` : 'Lugares'}
          lede={results.ok && results.value.total > 0 ? 'Puntaje y opiniones de Google Maps. El orden pesa el puntaje por la cantidad de opiniones.' : undefined}
        />
        {!results.ok ? (
          <Notice report>No pudimos leer los lugares en este momento. Probá de nuevo en un rato.</Notice>
        ) : results.value.items.length === 0 ? (
          <Notice>No encontramos lugares con esos filtros. Probá con otra ciudad o sin filtrar por tipo.</Notice>
        ) : (
          <>
            <PlaceList places={results.value.items} caption={title(search)} />
            <Pager
              page={search.page}
              pages={pages}
              prevHref={directoryHref({ ...search, page: search.page - 1 })}
              nextHref={directoryHref({ ...search, page: search.page + 1 })}
              anchor="lugares"
            />
          </>
        )}
      </section>

      {totals && !search.city && totals.cities.length > 0 ? (
        <section aria-labelledby="ciudades" className="mt-12">
          <SectionHeading id="ciudades" title="Por ciudad" />
          <ChipList
            label="Ciudades"
            items={totals.cities
              .filter((city) => city.places >= 10)
              .slice(0, 60)
              .map((city) => ({ href: `/restaurantes/${city.city}`, label: city.name, meta: count(city.places) }))}
          />
        </section>
      ) : null}
    </>
  );
}
