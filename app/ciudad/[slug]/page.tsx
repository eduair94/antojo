import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ZoneView } from '@/components/dish/zone-view';
import { allZones, zoneBySlug } from '@/lib/location';
import { fitTitle, pageMetadata } from '@/lib/seo';

export const revalidate = 1800;

export async function generateStaticParams() {
  const zones = await allZones();
  return zones.filter((zone) => zone.kind === 'city').map((zone) => ({ slug: zone.city }));
}

async function city(slug: string) {
  const zone = await zoneBySlug(slug);
  return zone?.kind === 'city' ? zone : undefined;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const zone = await city((await params).slug);
  if (!zone) return {};
  return pageMetadata({
    title: fitTitle(`Dónde comer en ${zone.name} y a qué precio`, `Dónde comer en ${zone.name}`),
    description: `Cuánto cuestan la milanesa, el chivito, la pizza y más platos en ${zone.name}, con los lugares que los venden del más barato al más caro.`,
    path: `/ciudad/${zone.city}`,
  });
}

export default async function CityPage({ params }: { params: Promise<{ slug: string }> }) {
  const zone = await city((await params).slug);
  if (!zone) notFound();
  return <ZoneView zone={zone} />;
}
