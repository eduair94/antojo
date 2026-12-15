import type { Metadata } from 'next';
import { Board } from '@/components/Board';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { ChangeList } from '@/components/ChangeList';
import { priceChanges } from '@/lib/catalog';
import { attempt, comparableChanges } from '@/lib/data';

export const revalidate = 1800;

export const metadata: Metadata = {
  title: 'Subas y bajas de precio en las cartas',
  description: 'Qué platos subieron o bajaron de precio en las cartas de restaurantes de Uruguay, con el precio anterior, el nuevo, las fechas de cada lectura y dónde.',
  alternates: { canonical: '/subas' },
};

const SHOWN = 30;
/** The newest changes, read in a few pages: enough to rank without asking for the whole history. */
const PAGES = [1, 2, 3, 4, 5];

export default async function PriceChangesPage() {
  const pages = await Promise.all(PAGES.map((page) => attempt(() => priceChanges({ kind: 'price', sort: 'newest', limit: 100, page }))));
  const failed = pages.find((result) => !result.ok);
  const changes = comparableChanges(pages.flatMap((result) => (result.ok ? result.value.items : [])));
  const ups = changes
    .filter((change) => (change.changePct ?? 0) > 0)
    .sort((a, b) => (b.changePct ?? 0) - (a.changePct ?? 0))
    .slice(0, SHOWN);
  const downs = changes
    .filter((change) => (change.changePct ?? 0) < 0)
    .sort((a, b) => (a.changePct ?? 0) - (b.changePct ?? 0))
    .slice(0, SHOWN);
  const nothing = failed && !failed.ok ? failed.error : null;

  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Subas de precio', href: '/subas' },
        ]}
      />
      <div className="page">
        <Board aria-labelledby="titulo">
          <h1 id="titulo" className="board-title">
            Subas y bajas de precio
          </h1>
          <p className="board-intro">
            Comparamos el precio de hoy de cada producto con la lectura anterior de la misma carta, y mostramos la fecha de las dos. Dejamos afuera los productos de menos de $150 y
            los saltos de más de 300 %, que casi siempre son otra porción u otro producto con el mismo nombre.
          </p>
        </Board>

        <section className="sheet" aria-labelledby="suben">
          <h2 id="suben">Los que más subieron</h2>
          {ups.length > 0 ? <ChangeList items={ups} label="Subas de precio" /> : <p className="notice">{nothing ?? 'Todavía no hay subas comparables para mostrar.'}</p>}
        </section>

        <section className="sheet" aria-labelledby="bajan">
          <h2 id="bajan">Los que más bajaron</h2>
          {downs.length > 0 ? <ChangeList items={downs} label="Bajas de precio" /> : <p className="notice">{nothing ?? 'Todavía no hay bajas comparables para mostrar.'}</p>}
        </section>
      </div>
    </>
  );
}
