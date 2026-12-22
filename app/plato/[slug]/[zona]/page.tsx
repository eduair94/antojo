import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { DishView, dishSearchHref } from '@/components/dish/dish-view';
import { ChipList } from '@/components/layout/chip-list';
import { SectionHeading } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { dishOffers, dishRows } from '@/lib/data';
import { dishShareImage, getDish, movedDishPath } from '@/lib/dish';
import { dishNumbers } from '@/lib/dish-places';
import { count, price } from '@/lib/format';
import { keepLastGood } from '@/lib/keep-last-good';
import { montevideoBarrios, zoneBySlug, zoneLabel, zoneLocation, zonePath, zoneSlug } from '@/lib/location';

export const revalidate = 1800;

/** Rendered on first visit and cached: there are dishes × places of them. */
export function generateStaticParams() {
  return [];
}

type Params = Promise<{ slug: string; zona: string }>;

/** Below this, the page is too thin to be worth indexing. */
const MIN_PLACES = 3;

async function resolve(params: Params) {
  const { slug, zona } = await params;
  const dish = getDish(slug);
  const zone = dish ? await zoneBySlug(zona) : undefined;
  if (!dish || !zone) return null;
  const location = zoneLocation(zone);
  const [offers, rows] = await Promise.all([dishOffers(dish, location), dishRows(dish, location)]);
  return { dish, zone, offers, rows };
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const found = await resolve(params);
  if (!found) return {};
  const { dish, zone, offers, rows } = found;
  const { places, from } = dishNumbers(offers.ok ? offers.value.summary : null, rows);
  const image = dishShareImage(dish);
  return {
    title: `${dish.name} en ${zone.name}: dónde comer y precios`,
    description:
      places > 0
        ? `${count(places)} ${places === 1 ? 'lugar vende' : 'lugares venden'} ${dish.name.toLowerCase()} en ${zoneLabel(zone)}, desde ${price(from)}. Ordenado por precio.`
        : `Dónde comer ${dish.name.toLowerCase()} en ${zoneLabel(zone)}.`,
    alternates: { canonical: `/plato/${dish.slug}/${zoneSlug(zone)}` },
    robots: places >= MIN_PLACES ? undefined : { index: false, follow: true },
    openGraph: image ? { images: [{ url: image.url, alt: image.alt }] } : undefined,
  };
}

export default async function DishInZonePage({ params }: { params: Params }) {
  const found = await resolve(params);
  if (!found) {
    const { slug, zona } = await params;
    const moved = movedDishPath(slug, zona);
    if (moved) permanentRedirect(moved);
    notFound();
  }
  const { dish, zone, offers, rows } = found;
  keepLastGood(offers);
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

  return (
    <DishView
      dish={dish}
      place={zoneLabel(zone)}
      scope={scope}
      path={path}
      crumbs={[
        { name: 'Inicio', href: '/' },
        { name: dish.name, href: `/plato/${dish.slug}` },
        { name: zone.name, href: path },
      ]}
      offers={offers}
      rows={rows}
      searchHref={dishSearchHref(dish, zoneSlug(zone))}
    >
      <section aria-label="Seguir buscando" className="mb-10 grid gap-8 md:grid-cols-2">
        {neighbours.length > 0 ? (
          <div>
            <SectionHeading id="cerca" title="Barrios cerca" />
            <ChipList items={neighbours.map((other) => ({ href: `/plato/${dish.slug}/${zoneSlug(other)}`, label: other.name }))} />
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
