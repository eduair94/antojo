import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { ChipList } from '@/components/layout/chip-list';
import { ItemListLd } from '@/components/layout/item-list-ld';
import { Notice, PageHeader, SectionHeading } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { MenuBrowser } from '@/components/vendor/menu-browser';
import { loadChain, loadChainMenu } from '@/lib/chain-reads';
import { branchesByCity, branchLabel, chainPath, classicLines, MIN_BRANCHES, priceGaps } from '@/lib/chains';
import { cityName, count, price, seen } from '@/lib/format';
import { keepLastGood } from '@/lib/keep-last-good';
import { bySection, shownPrice } from '@/lib/menu';
import { describe, fitTitle, pageMetadata } from '@/lib/seo';
import { dietsOnMenu } from '@/lib/data';
import { dishOfProduct } from '@/lib/taxonomy';
import { CATEGORIES } from '@/lib/taxonomy/schema';

export const revalidate = 1800;

export function generateStaticParams() {
  return [];
}

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const found = await loadChain((await params).slug);
  if (!found) return {};
  const { chain, branches } = found;
  const cities = new Set(branches.map((branch) => branch.city)).size;
  return pageMetadata({
    title: fitTitle(`${chain.name} Uruguay: precios de la carta y locales`, `${chain.name}: precios de la carta y locales`, `${chain.name}: precios y locales`),
    description: describe(
      `Precios de ${chain.name} en Uruguay, producto por producto, y cuánto cambian de un local a otro.`,
      `Sus ${count(branches.length)} locales con delivery${cities > 1 ? ` en ${count(cities)} ciudades` : ''}, con carta y horario.`,
    ),
    path: chainPath(chain),
    index: branches.length >= MIN_BRANCHES,
  });
}

/** A chain: its branches, and one menu made out of some of theirs, with the lowest and the highest price of each product. */
export default async function ChainPage({ params }: { params: Params }) {
  const found = await loadChain((await params).slug);
  if (!found || found.branches.length === 0) notFound();
  const { chain, branches } = found;
  const path = chainPath(chain);
  const menu = await loadChainMenu(branches);
  keepLastGood(menu);

  const listed = branchesByCity(branches);
  const cities = new Set(branches.map((branch) => branch.city)).size;
  const lines = menu.ok ? menu.value.lines : [];
  const sections = bySection(lines, {
    dishOf: dishOfProduct,
    dietsOf: await dietsOnMenu(
      lines,
      branches.map((vendor) => ({ vendor })),
    ),
  });
  const classics = classicLines(chain, lines);
  const { differ, example } = priceGaps(lines);
  const chips = listed.map((branch) => {
    const city = cityName(branch.city);
    const label = branchLabel(chain, branch.name ?? '') ?? branch.address?.street ?? city;
    return { href: `/local/${branch.id}`, label, meta: label === city ? undefined : city };
  });

  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Cadenas', href: '/cadenas' },
          { name: chain.name, href: path },
        ]}
      />
      <ItemListLd name={`Locales de ${chain.name} en Uruguay`} path={path} items={listed.map((branch) => ({ name: branch.name ?? chain.name, path: `/local/${branch.id}` }))} />
      <PageHeader
        title={`${chain.name}: precios y locales`}
        lede={`Cuánto cuesta cada producto de ${chain.name} (${chain.sells}) en Uruguay y ${branches.length === 1 ? 'su local' : `sus ${count(branches.length)} locales`} con delivery${cities > 1 ? `, en ${count(cities)} ciudades` : ''}.`}
      >
        <p className="text-sm text-muted-foreground">Antojo es independiente: esta no es la página oficial de {chain.name}.</p>
      </PageHeader>

      {classics.length > 0 ? (
        <section aria-labelledby="clasicos" className="mb-10">
          <SectionHeading
            id="clasicos"
            title={`Los clásicos de ${chain.name}`}
            lede={`Precio de lista para delivery.${classics.some((line) => line.range) && menu.ok ? ` Donde hay dos, son el menor y el mayor entre ${count(menu.value.read)} de sus ${count(branches.length)} locales.` : ''}`}
          />
          <ul className="grid rounded-xl border border-border bg-card px-4 sm:grid-cols-2 sm:gap-x-10">
            {classics.map((line) => (
              <li key={line.id} className="flex items-baseline justify-between gap-4 border-t border-border py-2.5 first:border-t-0 sm:nth-2:border-t-0">
                <span className="min-w-0">{line.name}</span>
                <span className="tabular shrink-0 font-semibold">{shownPrice({ price: line.price, currency: 'UYU', range: line.range ?? undefined })}</span>
              </li>
            ))}
          </ul>
          <Button variant="outline" asChild className="mt-3 h-10">
            <a href="#carta">Ver la carta completa</a>
          </Button>
        </section>
      ) : null}

      <section aria-labelledby="locales" className="mb-10">
        <SectionHeading id="locales" title="Locales" lede="Abrí el tuyo para ver sus precios de hoy, su horario y si llega a tu dirección." />
        <ChipList items={chips} label={`Locales de ${chain.name}`} rows={4} />
      </section>

      <section aria-labelledby="carta" className="mb-10">
        <SectionHeading
          id="carta"
          title="Carta y precios"
          lede={
            menu.ok && lines.length > 0
              ? `${menu.value.read === 1 ? 'La carta de un local' : `Comparamos las cartas de ${count(menu.value.read)} ${menu.value.read < branches.length ? `de sus ${count(branches.length)} ` : ''}locales`}, ${seen(menu.value.oldest).replace('visto', menu.value.read === 1 ? 'leída' : 'la más vieja leída')}. Son precios de lista para delivery, sin las promociones de cada día.`
              : undefined
          }
        />
        {differ > 0 ? (
          <p className="mb-4 rounded-xl border border-border bg-card px-4 py-3 text-sm">
            <strong className="text-primary">
              {count(differ)} de {count(lines.length)} productos {differ === 1 ? 'no cuesta' : 'no cuestan'} lo mismo en los locales que comparamos.
            </strong>{' '}
            {example ? `Por ejemplo, ${example.name}: de ${price(example.lowest)} a ${price(example.highest)}. ` : ''}
            Donde hay dos precios, son el menor y el mayor entre esos locales.
          </p>
        ) : null}
        {!menu.ok ? (
          <Notice report>{menu.error}</Notice>
        ) : sections.length === 0 ? (
          <Notice>Todavía no leímos la carta de sus locales.</Notice>
        ) : (
          <MenuBrowser vendorId={`cadena-${chain.slug}`} vendorName={chain.name} sections={sections} />
        )}
      </section>

      <section aria-labelledby="otros" className="mb-10">
        <SectionHeading id="otros" title="¿Y en otros lugares?" lede="Los mismos platos, en todos los locales que los venden." />
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link href={`/categoria/${chain.category}`}>{CATEGORIES[chain.category]}: precios en Uruguay</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/cadenas">Otras cadenas</Link>
          </Button>
        </div>
      </section>
    </>
  );
}
