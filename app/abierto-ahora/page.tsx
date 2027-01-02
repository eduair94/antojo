import { MapPinned } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ChipList } from '@/components/layout/chip-list';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { Notice, PageHeader, SectionHeading } from '@/components/layout/page-header';
import { HolidayNote } from '@/components/order/holiday-note';
import { OpenUntil } from '@/components/order/open-line';
import { PlaceList } from '@/components/place/place-list';
import { Button } from '@/components/ui/button';
import { mapHref } from '@/lib/map';
import { OPEN_PATH, openHeading, splitOpen } from '@/lib/open-kinds';
import { openLists } from '@/lib/open-places';
import { kindInfo, kindPath } from '@/lib/places';
import { DEFAULT_ZONE } from '@/lib/search';
import { pageMetadata } from '@/lib/seo';

/** Who is open changes by the minute: answered on each request, from lists kept in memory. */
export const dynamic = 'force-dynamic';

/** Places listed of each kind. */
const SHOWN = 6;

/** One-tap searches of the map, only what is open. */
const FOODS = ['pizza', 'hamburguesa', 'chivito', 'milanesa', 'empanadas', 'sushi', 'helado', 'bizcochos'];

export const metadata: Metadata = pageMetadata({
  title: 'Restaurantes abiertos ahora en Montevideo',
  description: 'Restaurantes, pizzerías, panaderías, bares y heladerías abiertos ahora en Montevideo: hasta qué hora, teléfono y menú. Y en el mapa, los de todo Uruguay.',
  path: OPEN_PATH,
});

export default async function OpenNowPage() {
  const lists = await openLists();
  const now = new Date();
  const kinds = (lists.ok ? lists.value : [])
    .filter(({ places }) => places.length > 0)
    .map(({ kind, places }) => ({ kind, read: places.length, ...splitOpen(places, now) }))
    // The longest lists first: what is closed at this hour goes to the end, and the two lists of a row are about as long.
    .sort((a, b) => Math.min(b.open.length, SHOWN) - Math.min(a.open.length, SHOWN));

  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Restaurantes', href: '/restaurantes' },
          { name: 'Abierto ahora', href: OPEN_PATH },
        ]}
      />
      <div className="mb-10 grid grid-cols-1 gap-x-8 gap-y-8 lg:grid-cols-2">
        <PageHeader
          className="mb-0"
          title="Abierto ahora en Montevideo"
          lede="Los mejor puntuados de cada tipo que están abiertos en este momento, según el horario que publican en Google Maps. Si vas a ir, llamá antes: el horario puede cambiar."
        >
          <Button asChild variant="ember" size="lg" className="w-full sm:w-auto">
            <Link href={mapHref({ lugares: true, abierto: true })}>
              <MapPinned aria-hidden="true" />
              Ver en el mapa los abiertos cerca tuyo
            </Link>
          </Button>
          <HolidayNote at={now.getTime()} />
        </PageHeader>

        <section aria-labelledby="comida">
          <SectionHeading id="comida" title="¿Qué tenés ganas de comer?" lede="En el mapa, solo los lugares abiertos que lo venden, con su precio." />
          {/* Filtered maps are not indexed. */}
          <ChipList
            label="Comida en lugares abiertos ahora"
            items={FOODS.map((q) => ({ href: mapHref({ q, abierto: true }), label: `${q[0].toUpperCase()}${q.slice(1)}`, thin: true }))}
          />
        </section>
      </div>

      {kinds.length === 0 ? <Notice report>No pudimos leer los horarios en este momento. Probá de nuevo en un rato.</Notice> : null}

      <div className="grid grid-cols-1 gap-x-8 gap-y-10 lg:grid-cols-2">
        {kinds.map(({ kind, read, open, next }) => {
          const { slug, label } = kindInfo(kind);
          const shown = open.slice(0, SHOWN);
          return (
            <section key={kind} aria-labelledby={slug} className="flex flex-col [&>ul]:flex-1">
              <SectionHeading
                id={slug}
                title={open.length > 0 ? openHeading(kind) : label}
                lede={
                  open.length > 0
                    ? `${open.length} de los ${read} mejor puntuados con horario publicado.`
                    : `Los ${read} mejor puntuados con horario publicado están cerrados.${next ? ` El primero en abrir es ${next.place.name}, ${next.when} a las ${next.time}.` : ''}`
                }
              />
              <PlaceList
                places={shown.map(({ place }) => place)}
                caption={openHeading(kind)}
                notes={Object.fromEntries(shown.map(({ place, intervals }) => [place.id, <OpenUntil key={place.id} intervals={intervals} at={now.getTime()} />]))}
              />
              <p className="mt-2">
                <Link href={kindPath(DEFAULT_ZONE, kind)} className="inline-flex h-10 items-center text-sm font-medium underline underline-offset-2">
                  {label}: ver todos los de Montevideo
                </Link>
              </p>
            </section>
          );
        })}
      </div>
    </>
  );
}
