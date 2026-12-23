import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ZoneView } from '@/components/dish/zone-view';
import { cityName } from '@/lib/format';
import { keepLastGood } from '@/lib/keep-last-good';
import { zoneBySlug, zoneSlug } from '@/lib/location';
import { zonePlaces } from '@/lib/zone-places';

export const revalidate = 1800;

export function generateStaticParams() {
  return [];
}

async function barrio(slug: string) {
  const zone = await zoneBySlug(slug);
  return zone && zone.kind !== 'city' ? zone : undefined;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const zone = await barrio((await params).slug);
  if (!zone) return {};
  return {
    title: `Restaurantes en ${zone.name}: dónde comer y a qué precio`,
    description: `Restaurantes, parrillas, bares y cafeterías de ${zone.name}, ${cityName(zone.city)}, con puntaje, teléfono y horario, y el precio de la milanesa, el chivito, la pizza y más platos en la zona.`,
    alternates: { canonical: `/barrio/${zoneSlug(zone)}` },
  };
}

export default async function BarrioPage({ params }: { params: Promise<{ slug: string }> }) {
  const zone = await barrio((await params).slug);
  if (!zone) notFound();
  const places = await zonePlaces(zone);
  keepLastGood(places.best);
  return <ZoneView zone={zone} parent={{ name: cityName(zone.city), href: `/ciudad/${zone.city}` }} places={places} />;
}
