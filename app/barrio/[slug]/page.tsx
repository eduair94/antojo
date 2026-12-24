import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ZoneView } from '@/components/dish/zone-view';
import { cityName } from '@/lib/format';
import { keepLastGood } from '@/lib/keep-last-good';
import { zoneBySlug, zoneLabel, zoneSlug } from '@/lib/location';
import { zonePlaces } from '@/lib/zone-places';
import { describe, fitTitle, pageMetadata } from '@/lib/seo';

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
  // "Centro" and other names repeat across cities: outside Montevideo the title says which.
  const name = zone.city === 'montevideo' ? zone.name : zoneLabel(zone);
  return pageMetadata({
    title: fitTitle(`Restaurantes en ${name}: dónde comer y precios`, `Restaurantes en ${name}`),
    description: describe(
      `Restaurantes, parrillas, bares y cafeterías de ${zoneLabel(zone)}, con puntaje, teléfono y horario.`,
      'Y cuánto cuestan la milanesa, el chivito y la pizza en la zona.',
    ),
    path: `/barrio/${zoneSlug(zone)}`,
  });
}

export default async function BarrioPage({ params }: { params: Promise<{ slug: string }> }) {
  const zone = await barrio((await params).slug);
  if (!zone) notFound();
  const places = await zonePlaces(zone);
  keepLastGood(places.best);
  return <ZoneView zone={zone} parent={{ name: cityName(zone.city), href: `/ciudad/${zone.city}` }} places={places} />;
}
