import type { Metadata } from 'next';
import Link from 'next/link';
import { Board, DishBanner, DishBoard, DishPicture } from '@/components/Board';
import { JsonLd } from '@/components/JsonLd';
import { PriceLadder } from '@/components/PriceLadder';
import { SearchForm } from '@/components/SearchForm';
import { overview } from '@/lib/catalog';
import { attempt, dishLadder, dishSummary, onlyPriced } from '@/lib/data';
import { DISHES, dishBySlug } from '@/lib/dishes';
import { count } from '@/lib/format';
import { SITE, absolute } from '@/lib/site';

export const revalidate = 1800;

export const metadata: Metadata = { alternates: { canonical: '/' } };

const FEATURED = 'milanesa-napolitana';
const COUNTER = ['chivito-al-pan', 'pizza-muzzarella', 'hamburguesa', 'empanadas'];
const MORE = ['chivito-al-plato', 'milanesa-al-pan', 'ravioles', 'rolls-de-sushi', 'asado', 'faina', 'flan', 'chaja'];

export default async function Home() {
  const dish = dishBySlug(FEATURED)!;
  const where = { city: 'montevideo' };
  const counterDishes = COUNTER.map((slug) => dishBySlug(slug)!);
  const moreDishes = MORE.map((slug) => dishBySlug(slug)!);

  const [summary, ladder, counterSummaries, moreSummaries, totals] = await Promise.all([
    dishSummary(dish, where),
    dishLadder(dish, where, 6),
    Promise.all(counterDishes.map((item) => dishSummary(item))),
    Promise.all(moreDishes.map((item) => dishSummary(item))),
    attempt(() => overview()),
  ]);
  const hits = ladder.ok ? onlyPriced(ladder.value.items) : [];

  return (
    <div className="page">
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: SITE.name,
          url: SITE.url,
          inLanguage: 'es-UY',
          potentialAction: { '@type': 'SearchAction', target: `${absolute('/buscar')}?q={q}`, 'query-input': 'required name=q' },
        }}
      />
      <Board aria-labelledby="pregunta">
        <h1 id="pregunta" className="board-title">
          ¿Qué tenés ganas de comer?
        </h1>
        <SearchForm />
        <DishBanner name={dish.name} summary={summary} scope="en Montevideo" />
        <div className="board-grid">
          <DishPicture dish={dish} priority />
          <div>
            {hits.length > 0 ? (
              <PriceLadder hits={hits} caption={`Los lugares más baratos para ${dish.name} en Montevideo`} photos />
            ) : (
              <p className="notice">{ladder.ok ? 'Todavía no hay precios recientes para este plato.' : ladder.error}</p>
            )}
            <div className="board-foot">
              <span>Ordenado del más barato al más caro. Elegí tu barrio en el buscador para ver distancias.</span>
              <Link href={`/plato/${dish.slug}`}>Ver todos los lugares</Link>
            </div>
          </div>
        </div>
      </Board>

      <section className="counter" aria-labelledby="mostrador">
        <h2 id="mostrador" className="visually-hidden">
          Otros platos
        </h2>
        <ul className="stalls">
          {counterDishes.map((item, index) => (
            <li key={item.slug}>
              <DishBoard dish={item} summary={counterSummaries[index]} />
            </li>
          ))}
        </ul>
      </section>

      <section className="hall-section" aria-labelledby="pasillo">
        <h2 id="pasillo" className="hall-heading">
          Recorré el mercado
        </h2>
        <p className="hall-lede">
          {totals.ok
            ? `${count(totals.value.products)} productos con precio en ${count(totals.value.vendorsWithMenu)} cartas de restaurantes de todo Uruguay, ordenados por plato.`
            : 'Precios de las cartas de restaurantes de todo Uruguay, ordenados por plato.'}
        </p>
        <ul className="stalls">
          {moreDishes.map((item, index) => (
            <li key={item.slug}>
              <DishBoard dish={item} summary={moreSummaries[index]} />
            </li>
          ))}
        </ul>
        <p className="board-foot board-foot--hall">
          <span>{DISHES.length} platos en el directorio.</span>
          <Link href="/platos" className="button-iron">
            Ver todos los platos
          </Link>
        </p>
      </section>

      <section className="hall-section columns" aria-label="Más formas de buscar">
        <div>
          <h2 className="hall-heading">Por barrio</h2>
          <p className="hall-lede">Elegí un barrio de Montevideo o una ciudad y mirá qué cuesta cada plato ahí, con la distancia a cada lugar.</p>
          <Link href="/barrios" className="button-iron">
            Barrios y ciudades
          </Link>
        </div>
        <div>
          <h2 className="hall-heading">Subas de precio</h2>
          <p className="hall-lede">Cada vez que una carta cambia, lo anotamos. Mirá qué platos subieron y dónde.</p>
          <Link href="/subas" className="button-iron">
            Ver las subas
          </Link>
        </div>
        <div>
          <h2 className="hall-heading">Para negocios</h2>
          <p className="hall-lede">Precio de mercado de cada plato por barrio, competencia alrededor de tu local y cambios de precio, también por API.</p>
          <Link href="/negocios" className="button-iron">
            Datos para tu negocio
          </Link>
        </div>
      </section>
    </div>
  );
}
