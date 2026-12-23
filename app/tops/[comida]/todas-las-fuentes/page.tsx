import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TopView, topMetadata } from '@/components/tops/top-view';
import { allTops, topBySlug } from '@/lib/tops';

export const revalidate = 21600;
export const dynamicParams = false;

export function generateStaticParams() {
  return allTops()
    .filter(({ list }) => list.broad)
    .map(({ slug }) => ({ comida: slug }));
}

type Params = Promise<{ comida: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  return topMetadata(topBySlug((await params).comida), 'fuentes');
}

export default async function TopEverySourcePage({ params }: { params: Params }) {
  const top = topBySlug((await params).comida);
  if (!top?.list.broad) notFound();
  return <TopView top={top} view="fuentes" />;
}
