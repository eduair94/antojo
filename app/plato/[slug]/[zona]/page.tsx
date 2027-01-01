import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { cache } from 'react';
import { DishView, dishSearchHref } from '@/components/dish/dish-view';
import { ChipList } from '@/components/layout/chip-list';
import { SectionHeading } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { dishOffers, dishRows, thinAreas, unpricedPlaces } from '@/lib/data';
import { getDish, movedDishPath } from '@/lib/dish';
import { dishNumbers, MIN_INDEXED_PLACES } from '@/lib/dish-places';
import { keepLastGood } from '@/lib/keep-last-good';
import { montevideoBarrios, zoneBySlug, zoneLabel, zoneLocation, zonePath, zoneSlug } from '@/lib/location';
import { dishInZoneMetadata } from '@/lib/dish-seo';

export const revalidate = 1800;

/** Rendered on first visit and cached: there are dishes × places of them. */
export function generateStaticParams() {
  return [];
}

type Params = Promise<{ slug: string; zona: string }>;

// Metadata and page share one reading per request. The two strings are stable
// cache keys even when Next gives each caller a different params object.
const resolve = cache(async (slug: string, zona: string) => {
  const dish = getDish(slug);
  const zone = dish ? await zoneBySlug(zona) : undefined;
  if (!dish || !zone) return null;
  const location = zoneLocation(zone);
  const [offers, rows] = await Promise.all([dishOffers(dish, location), dishRows(dish, location)]);
  return { dish, zone, location, offers, rows };
});

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug, zona } = await params;
  const found = await resolve(slug, zona);
  if (!found) return {};
  const { dish, zone, offers, rows } = found;
  const numbers = dishNumbers(offers.ok ? offers.value : null, rows);
  return dishInZoneMetadata(dish, numbers, { name: zone.name, label: zoneLabel(zone), slug: zoneSlug(zone), isCity: zone.kind === 'city' }, numbers.places >= MIN_INDEXED_PLACES);
}

export default async function DishInZonePage({ params }: { params: Params }) {
  const { slug, zona } = await params;
  const found = await resolve(slug, zona);
  if (!found) {
    const moved = movedDishPath(slug, zona);
    if (moved) permanentRedirect(moved);
    notFound();
  }
  const { dish, zone, location, offers, rows } = found;
  keepLastGood(offers);
  const unpriced = await unpricedPlaces(dish, location);
  const path = `/plato/${dish.slug}/${zoneSlug(zone)}`;
  const isBarrio = zone.kind !== 'city';
  const scope = isBarrio ? `a 2 km de ${zone.name}` : `en ${zone.name}`;
  const neighbours = isBarrio
    ? (await montevideoBarrios())
        .filter((other) => other.id !== zone.id)
        .map((other) => ({ other, km: Math.hypot((other.lat - zone.lat) * 111, (other.lng - zone.lng) * 92) }))
        .sort((a, b) => a.km - b.km)
        .slice(0, 8)
        .map(({ other }) => other)
    : [];
  // Without this, thin pages lead crawlers from one to the next through all 60 barrios.
  const thin = await thinAreas(
    dish,
    neighbours.map((other) => ({ slug: zoneSlug(other), location: zoneLocation(other) })),
  );

  return (
    <DishView
      dish={dish}
      place={zoneLabel(zone)}
      scope={scope}
      zona={zoneSlug(zone)}
      path={path}
      crumbs={[
        { name: 'Inicio', href: '/' },
        { name: dish.name, href: `/plato/${dish.slug}` },
        { name: zone.name, href: path },
      ]}
      offers={offers}
      rows={rows}
      unpriced={unpriced}
      searchHref={dishSearchHref(dish, zoneSlug(zone))}
    >
      <section aria-label="Seguir buscando" className="mb-10 grid gap-8 md:grid-cols-2">
        {neighbours.length > 0 ? (
          <div>
            <SectionHeading id="cerca" title="Barrios cerca" />
            <ChipList items={neighbours.map((other) => ({ href: `/plato/${dish.slug}/${zoneSlug(other)}`, label: other.name, thin: thin.has(zoneSlug(other)) }))} />
          </div>
        ) : null}
        <div>
          <SectionHeading id="zona" title={`Todo ${isBarrio ? 'el barrio' : 'en la ciudad'}`} lede={`Los demás platos ${scope}, con su precio.`} />
          <Button asChild>
            <Link href={zonePath(zone)}>Ver {zone.name}</Link>
          </Button>
        </div>
      </section>
    </DishView>
  );
}
