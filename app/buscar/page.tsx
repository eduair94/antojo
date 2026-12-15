import type { Metadata } from 'next';
import Link from 'next/link';
import { Board } from '@/components/Board';
import { PriceLadder } from '@/components/PriceLadder';
import { SearchForm } from '@/components/SearchForm';
import { searchProducts, type ProductQuery } from '@/lib/catalog';
import { attempt, onlyPriced } from '@/lib/data';
import { DISHES } from '@/lib/dishes';
import { count, price } from '@/lib/format';
import { placeFromParams } from '@/lib/location';
import { normalize } from '@/lib/text';

type Params = Record<string, string | string[] | undefined>;

const PAGE_SIZE = 20;
const SORTS = { price_asc: 'Más barato primero', price_desc: 'Más caro primero', distance: 'Más cerca primero', discount: 'Mayor descuento' } as const;
type Sort = keyof typeof SORTS;

function one(params: Params, key: string): string | undefined {
  const value = params[key];
  return (Array.isArray(value) ? value[0] : value)?.trim() || undefined;
}

export async function generateMetadata({ searchParams }: { searchParams: Promise<Params> }): Promise<Metadata> {
  const q = one(await searchParams, 'q');
  return {
    title: q ? `Dónde comer ${q}` : 'Buscar un plato',
    // Result pages are endless combinations; the dish pages are the indexable version.
    robots: { index: false, follow: true },
  };
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const q = one(params, 'q')?.slice(0, 80);
  const place = await placeFromParams(params);
  const maxPrice = Number(one(params, 'max')) || undefined;
  const onSale = one(params, 'oferta') === '1';
  const requested = one(params, 'orden') as Sort | undefined;
  const sort: Sort = requested && requested in SORTS && (requested !== 'distance' || place.hasPoint) ? requested : place.hasPoint ? 'distance' : 'price_asc';
  const pageNumber = Math.max(1, Math.min(50, Number(one(params, 'pagina')) || 1));
  const zone = one(params, 'zona');
  const radius = one(params, 'radio');

  // A query that names one of our dishes gets a link to its page.
  const known = q ? DISHES.find((dish) => normalize(dish.name) === normalize(q) || normalize(dish.query) === normalize(q)) : undefined;

  const query: ProductQuery = {
    q,
    match: 'name',
    ...place.location,
    maxPrice,
    onSale: onSale || undefined,
    perVendor: 2,
    sort,
    page: pageNumber,
    limit: PAGE_SIZE,
  };
  const result = q ? await attempt(() => searchProducts(query)) : null;
  const hits = result?.ok ? onlyPriced(result.value.items) : [];
  const total = result?.ok ? result.value.total : 0;
  const stats = result?.ok ? result.value.stats : undefined;
  const pages = Math.ceil(total / PAGE_SIZE);

  const link = (overrides: Record<string, string | undefined>) => {
    const next = new URLSearchParams();
    const base: Record<string, string | undefined> = {
      q,
      zona: zone,
      radio: radius,
      lat: one(params, 'lat'),
      lng: one(params, 'lng'),
      max: one(params, 'max'),
      oferta: onSale ? '1' : undefined,
      orden: requested,
    };
    for (const [key, value] of Object.entries({ ...base, ...overrides })) if (value) next.set(key, value);
    return `/buscar?${next.toString()}`;
  };

  return (
    <div className="page">
      <Board aria-labelledby="resultado">
        <h1 id="resultado" className="board-title">
          {q ? `${q[0].toUpperCase()}${q.slice(1)}` : '¿Qué tenés ganas de comer?'}
        </h1>
        {q && stats && stats.products > 0 ? (
          <p className="board-lede tabular">
            {count(stats.vendors)} {stats.vendors === 1 ? 'lugar' : 'lugares'} en {place.label} · desde {price(stats.min)} · mediana {price(stats.median)}
          </p>
        ) : null}
        <SearchForm query={q} zone={zone ?? place.zoneId} hidden={{ radio: radius, max: one(params, 'max'), oferta: onSale ? '1' : undefined, orden: requested }} autoFocus={!q} />

        {q ? (
          <form className="filters" action="/buscar" method="get" aria-label="Filtros">
            <input type="hidden" name="q" value={q} />
            {zone ? <input type="hidden" name="zona" value={zone} /> : null}
            {one(params, 'lat') ? <input type="hidden" name="lat" value={one(params, 'lat')} /> : null}
            {one(params, 'lng') ? <input type="hidden" name="lng" value={one(params, 'lng')} /> : null}
            <label>
              Radio
              <select name="radio" defaultValue={radius ?? ''}>
                <option value="">{place.hasPoint ? 'Automático' : 'Toda la ciudad'}</option>
                {[1, 2, 3, 5, 10].map((km) => (
                  <option key={km} value={km}>
                    {km} km
                  </option>
                ))}
              </select>
            </label>
            <label>
              Precio máximo
              <input type="number" name="max" min={0} step={10} inputMode="numeric" placeholder="$" defaultValue={one(params, 'max')} />
            </label>
            <label>
              Orden
              <select name="orden" defaultValue={sort}>
                {(Object.keys(SORTS) as Sort[])
                  .filter((key) => key !== 'distance' || place.hasPoint)
                  .map((key) => (
                    <option key={key} value={key}>
                      {SORTS[key]}
                    </option>
                  ))}
              </select>
            </label>
            <label className="check">
              <input type="checkbox" name="oferta" value="1" defaultChecked={onSale} />
              Solo con descuento
            </label>
            <button type="submit">Aplicar</button>
          </form>
        ) : null}

        <div className="board-body">
          {!q ? (
            <p className="board-lede">Escribí un plato: milanesa, chivito, pizza, sushi, empanadas…</p>
          ) : result && !result.ok ? (
            <p className="notice">{result.error}</p>
          ) : hits.length === 0 ? (
            <p className="notice">
              No encontramos «{q}» en {place.label}
              {maxPrice ? ` por menos de ${price(maxPrice)}` : ''}. Probá con otro nombre, otro barrio o un radio mayor.
            </p>
          ) : (
            <PriceLadder
              hits={hits}
              startRank={(pageNumber - 1) * PAGE_SIZE + 1}
              lightFirst={sort === 'price_asc' && !maxPrice}
              photos
              caption={`Resultados para ${q} en ${place.label}`}
            />
          )}
        </div>

        {pages > 1 ? (
          <nav className="pager" aria-label="Páginas">
            {pageNumber > 1 ? <Link href={link({ pagina: String(pageNumber - 1) })}>← Anteriores</Link> : <span />}
            <span className="tabular">
              Página {pageNumber} de {Math.min(pages, 50)}
            </span>
            {pageNumber < Math.min(pages, 50) ? <Link href={link({ pagina: String(pageNumber + 1) })}>Siguientes →</Link> : <span />}
          </nav>
        ) : null}

        {known ? (
          <div className="board-foot">
            <span>Precios de mercado, barrios y ciudades de este plato:</span>
            <Link href={`/plato/${known.slug}`}>Ver la página de {known.name}</Link>
          </div>
        ) : null}
      </Board>
    </div>
  );
}
