import type { Metadata } from 'next';
import Link from 'next/link';
import { Board } from '@/components/Board';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { priceChanges, type PriceChange } from '@/lib/catalog';
import { attempt, saneChanges } from '@/lib/data';
import { cityName, count, percent, price, seen } from '@/lib/format';

export const revalidate = 1800;

export const metadata: Metadata = {
  title: 'Subas y bajas de precio en las cartas',
  description: 'Qué platos subieron o bajaron de precio en las cartas de restaurantes de Uruguay, con el precio anterior, el nuevo y dónde.',
  alternates: { canonical: '/subas' },
};

const SHOWN = 30;

function ChangeList({ items, label }: { items: PriceChange[]; label: string }) {
  return (
    <ul className="enamel-list" aria-label={label}>
      {items.map((change) => (
        <li key={`${change.vendor.id}-${change.product.id}-${change.at}`}>
          <span>
            {change.product.name} · <Link href={`/local/${change.vendor.id}`}>{change.vendor.name ?? 'Local'}</Link>
          </span>
          <span className={`figure tabular ${(change.changePct ?? 0) > 0 ? 'up' : 'down'}`}>{percent(change.changePct)}</span>
          <span className="meta tabular">
            {price(change.previousPrice)} → {price(change.price)}
            {change.vendor.city ? ` · ${cityName(change.vendor.city)}` : ''} · {seen(change.at).replace('visto', 'cambió')}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default async function PriceChangesPage() {
  const [up, down] = await Promise.all([
    attempt(() => priceChanges({ kind: 'price', sort: 'increase', limit: 100 })),
    attempt(() => priceChanges({ kind: 'price', sort: 'decrease', limit: 100 })),
  ]);
  const ups = up.ok
    ? saneChanges(up.value.items)
        .filter((change) => (change.changePct ?? 0) > 0)
        .slice(0, SHOWN)
    : [];
  const downs = down.ok
    ? saneChanges(down.value.items)
        .filter((change) => (change.changePct ?? 0) < 0)
        .slice(0, SHOWN)
    : [];
  const total = up.ok ? up.value.total : null;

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
            Cada vez que volvemos a leer una carta comparamos los precios con la lectura anterior.
            {total != null ? ` Llevamos ${count(total)} cambios anotados.` : ''} Dejamos afuera los productos de menos de $150 y los saltos de más de 80 %, que casi siempre son
            cambios de porción o de producto, no de precio.
          </p>
        </Board>
        <section className="sheet" aria-labelledby="suben">
          <h2 id="suben">Los que más subieron</h2>
          {!up.ok ? (
            <p className="notice">{up.error}</p>
          ) : ups.length === 0 ? (
            <p className="notice">No hay subas recientes para mostrar.</p>
          ) : (
            <ChangeList items={ups} label="Subas de precio" />
          )}
        </section>

        <section className="sheet" aria-labelledby="bajan">
          <h2 id="bajan">Los que más bajaron</h2>
          {!down.ok ? (
            <p className="notice">{down.error}</p>
          ) : downs.length === 0 ? (
            <p className="notice">No hay bajas recientes para mostrar.</p>
          ) : (
            <ChangeList items={downs} label="Bajas de precio" />
          )}
        </section>
      </div>
    </>
  );
}
