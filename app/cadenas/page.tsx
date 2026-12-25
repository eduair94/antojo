import type { Metadata } from 'next';
import Link from 'next/link';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { ItemListLd } from '@/components/layout/item-list-ld';
import { Notice, PageHeader } from '@/components/layout/page-header';
import { loadChain } from '@/lib/chain-reads';
import { CHAINS, chainPath, MIN_BRANCHES } from '@/lib/chains';
import { attempt } from '@/lib/data';
import { count } from '@/lib/format';
import { keepLastGood } from '@/lib/keep-last-good';
import { pageMetadata } from '@/lib/seo';

export const revalidate = 1800;

export const metadata: Metadata = pageMetadata({
  title: 'Cadenas de comida en Uruguay: precios y locales',
  description: "Grido, McDonald's, Mostaza, La Pasiva, Freddo y más: cuánto cuesta cada producto, cuánto cambia de un local a otro y dónde están sus locales.",
  path: '/cadenas',
});

/** Every chain with a page, the one with more branches first. */
export default async function ChainsPage() {
  const read = await Promise.all(CHAINS.map((chain) => attempt(() => loadChain(chain.slug))));
  keepLastGood(...read);
  const chains = read
    .flatMap((found) => (found.ok && found.value ? [found.value] : []))
    .filter(({ branches }) => branches.length >= MIN_BRANCHES)
    .map(({ chain, branches }) => ({ chain, branches: branches.length, cities: new Set(branches.map((branch) => branch.city)).size }))
    .sort((a, b) => b.branches - a.branches);

  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Cadenas', href: '/cadenas' },
        ]}
      />
      <ItemListLd name="Cadenas de comida en Uruguay" path="/cadenas" items={chains.map(({ chain }) => ({ name: chain.name, path: chainPath(chain) }))} />
      <PageHeader title="Cadenas de comida" lede="Elegí una y mirá cuánto cuesta cada producto, cuánto cambia el precio de un local a otro y qué locales tiene en Uruguay." />
      {chains.length === 0 ? (
        <Notice report>No pudimos leer las cadenas en este momento. Probá de nuevo en un rato.</Notice>
      ) : (
        <ul className="mb-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {chains.map(({ chain, branches, cities }) => (
            <li key={chain.slug}>
              <Link
                href={chainPath(chain)}
                className="flex h-full flex-col gap-1 rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <span className="text-lg font-bold">{chain.name}</span>
                <span className="text-sm text-muted-foreground">{chain.sells.charAt(0).toUpperCase() + chain.sells.slice(1)}</span>
                <span className="tabular text-sm text-muted-foreground">
                  {count(branches)} locales{cities > 1 ? ` en ${count(cities)} ciudades` : ''}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
