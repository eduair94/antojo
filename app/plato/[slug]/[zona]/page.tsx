import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DishView, dishLocationQuery } from '@/components/DishView';
import { dishLadder, dishSummary } from '@/lib/data';
import { dishBySlug, dishImage } from '@/lib/dishes';
import { count, price } from '@/lib/format';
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
  const dish = dishBySlug(slug);
  const zone = dish ? await zoneBySlug(zona) : undefined;
  if (!dish || !zone) return null;
  const location = zoneLocation(zone);
  const [summary, ladder] = await Promise.all([dishSummary(dish, location), dishLadder(dish, location, 12)]);
  return { dish, zone, summary, ladder };
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const found = await resolve(params);
  if (!found) return {};
  const { dish, zone, summary } = found;
  const places = summary?.vendors ?? 0;
  return {
    title: `${dish.name} en ${zone.name}: dónde comer y precios`,
    description:
      places > 0
        ? `${count(places)} ${places === 1 ? 'lugar vende' : 'lugares venden'} ${dish.name.toLowerCase()} en ${zoneLabel(zone)}, desde ${price(summary?.min)}. Ordenado por precio.`
        : `Dónde comer ${dish.name.toLowerCase()} en ${zoneLabel(zone)}.`,
    alternates: { canonical: `/plato/${dish.slug}/${zoneSlug(zone)}` },
    robots: places >= MIN_PLACES ? undefined : { index: false, follow: true },
    openGraph: { images: [{ url: dishImage(dish.slug), width: 800, height: 620, alt: `${dish.name}, imagen ilustrativa` }] },
  };
}

export default async function DishInZonePage({ params }: { params: Params }) {
  const found = await resolve(params);
  if (!found) notFound();
  const { dish, zone, summary, ladder } = found;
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
      summary={summary}
      ladder={ladder}
      ladderCaption={`Dónde comer ${dish.name.toLowerCase()} ${scope}, del más barato al más caro`}
      searchHref={dishLocationQuery(dish, { zona: zoneSlug(zone) })}
    >
      <section className="hall-section columns" aria-label="Seguir buscando">
        {neighbours.length > 0 ? (
          <div>
            <h2 className="hall-heading">Barrios cerca</h2>
            <ul className="chip-list">
              {neighbours.map((other) => (
                <li key={other.id}>
                  <Link href={`/plato/${dish.slug}/${zoneSlug(other)}`}>{other.name}</Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <div>
          <h2 className="hall-heading">Todo {isBarrio ? 'el barrio' : 'en la ciudad'}</h2>
          <p className="hall-lede">Los demás platos {scope}, con su precio de mercado.</p>
          <Link href={zonePath(zone)} className="button-iron">
            Ver {zone.name}
          </Link>
        </div>
      </section>
    </DishView>
  );
}
