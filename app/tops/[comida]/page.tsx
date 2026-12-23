import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { ChipList } from '@/components/layout/chip-list';
import { JsonLd } from '@/components/layout/json-ld';
import { PageHeader, SectionHeading } from '@/components/layout/page-header';
import { SourceList } from '@/components/tops/source-list';
import { TierBoard } from '@/components/tops/tier-board';
import { TopCard } from '@/components/tops/top-card';
import { TopMethod } from '@/components/tops/top-method';
import { TopReachBar } from '@/components/tops/top-reach';
import { attempt } from '@/lib/data';
import { getDish } from '@/lib/dish';
import { shortDate } from '@/lib/format';
import { keepLastGood } from '@/lib/keep-last-good';
import { absolute } from '@/lib/site';
import { allTops, topBySlug, topPath, topsUpdated } from '@/lib/tops';
import { brandLines, foodLines } from '@/lib/tops/live';
import { listText } from '@/lib/tops/text';

export const revalidate = 21600;
export const dynamicParams = false;

export function generateStaticParams() {
  return allTops().map(({ slug }) => ({ comida: slug }));
}

/** What a brand's products are called on a menu, to search for them. */
const BRAND_WORD: Record<string, string> = { alfajor: 'alfajor', helado: 'helado', pancho: 'pancho', choripan: 'chorizo' };

type Params = Promise<{ comida: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const top = topBySlug((await params).comida);
  if (!top) return {};
  const first = top.list.entries.slice(0, 3).map(({ name }) => name);
  return {
    title: `${top.title} de Uruguay según la gente`,
    description: `${first.join(', ')} y más: ${listText(top.list)}, contadas en una tier list con precios de su carta.`,
    alternates: { canonical: topPath(top) },
    openGraph: top.dish ? { images: [{ url: `/platos/${top.dish}.webp`, alt: top.name }] } : undefined,
  };
}

export default async function TopPage({ params }: { params: Params }) {
  const top = topBySlug((await params).comida);
  if (!top) notFound();
  const { list } = top;
  const dish = top.dish ? getDish(top.dish) : undefined;
  const path = topPath(top);
  // A brand has no page here: its products are found by searching for it.
  const brandQuery = (name: string) => (BRAND_WORD[top.food] ? `${BRAND_WORD[top.food]} ${name}` : name);
  const reads = await Promise.all(
    list.entries.map((entry) => attempt(() => (entry.kind === 'marca' ? brandLines(entry.name, brandQuery(entry.name)) : foodLines(entry, top.categories)))),
  );
  keepLastGood(...reads);
  const lines = reads.map((read) => (read.ok ? read.value : []));

  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Tops', href: '/tops' },
          { name: top.name, href: path },
        ]}
      />
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          name: `${top.title} de Uruguay según la gente`,
          itemListOrder: 'https://schema.org/ItemListOrderDescending',
          numberOfItems: list.entries.length,
          itemListElement: list.entries.map((entry, index) => ({ '@type': 'ListItem', position: index + 1, name: entry.name, url: absolute(entry.href ?? topPath(top, entry)) })),
        }}
      />
      <PageHeader title={`${top.title} de Uruguay`} lede={`Según la gente: ${listText(list)}.`}>
        <p className="text-sm text-muted-foreground">Contadas el {shortDate(`${topsUpdated()}T12:00:00Z`)}. Tocá un local para ver qué dicen y qué pedir.</p>
      </PageHeader>

      <section aria-label="Tier list" className="mb-12">
        <TopReachBar places={list.entries.flatMap(({ points }) => (points.length > 0 ? [points] : []))} />
        <TierBoard entries={list.entries} label={`Tier list: ${top.name.toLowerCase()}`} />
      </section>

      <section aria-labelledby="detalle" className="mb-12">
        <SectionHeading id="detalle" title="Puesto por puesto" lede="Qué dicen de cada uno, y lo que vende hoy con su precio." />
        <ol className="grid gap-3">
          {list.entries.map((entry, index) => (
            <TopCard
              key={entry.slug}
              entry={entry}
              position={index + 1}
              lines={lines[index]}
              buyHref={entry.kind === 'marca' && lines[index].length > 0 ? `/buscar?q=${encodeURIComponent(brandQuery(entry.name))}` : null}
            />
          ))}
        </ol>
      </section>

      {dish ? (
        <section aria-labelledby="precios" className="mb-12">
          <SectionHeading id="precios" title={`${dish.name}, por precio`} lede="La misma comida en todas las cartas del país, de la más barata a la más cara." />
          <ChipList items={[{ href: `/plato/${dish.slug}`, label: `Dónde comer ${dish.name.toLowerCase()}` }]} />
        </section>
      ) : null}

      <TopMethod brands={list.entries.some(({ kind }) => kind === 'marca')} />

      <section aria-labelledby="fuentes" className="mb-12">
        <SectionHeading id="fuentes" title="De dónde salen" lede={`Las conversaciones, los videos y las notas con más opiniones, de las ${list.threads} fuentes que leímos.`} />
        <SourceList links={list.links} />
      </section>

      <section aria-labelledby="otros" className="mb-4">
        <SectionHeading id="otros" title="Otros tops" />
        <ChipList
          items={allTops()
            .filter(({ slug }) => slug !== top.slug)
            .map((other) => ({ href: topPath(other), label: other.name }))}
        />
      </section>
    </>
  );
}
