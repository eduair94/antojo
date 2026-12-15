import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ZoneView } from '@/components/ZoneView';
import { cityName } from '@/lib/format';
import { zoneBySlug, zoneSlug } from '@/lib/location';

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
    title: `Dónde comer en ${zone.name} y a qué precio`,
    description: `Precio de mercado de la milanesa, el chivito, la pizza y más platos a menos de 2 km de ${zone.name}, ${cityName(zone.city)}.`,
    alternates: { canonical: `/barrio/${zoneSlug(zone)}` },
  };
}

export default async function BarrioPage({ params }: { params: Promise<{ slug: string }> }) {
  const zone = await barrio((await params).slug);
  if (!zone) notFound();
  return <ZoneView zone={zone} parent={{ name: cityName(zone.city), href: `/ciudad/${zone.city}` }} />;
}
