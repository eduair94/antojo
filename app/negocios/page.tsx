import type { Metadata } from 'next';
import Link from 'next/link';
import { Board } from '@/components/Board';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { overview } from '@/lib/catalog';
import { attempt, dishSummary } from '@/lib/data';
import { dishBySlug } from '@/lib/dishes';
import { count, price, seen } from '@/lib/format';
import { SITE } from '@/lib/site';

export const revalidate = 1800;

export const metadata: Metadata = {
  title: 'Datos de precios para restaurantes',
  description: 'Precio de mercado de cada plato por barrio, la competencia alrededor de tu local y los cambios de precio en las cartas de Uruguay. También por API.',
  alternates: { canonical: '/negocios' },
};

const SAMPLE = ['milanesa-napolitana', 'chivito-al-pan', 'pizza-muzzarella', 'hamburguesa', 'empanadas', 'rolls-de-sushi'];
const MONTEVIDEO = { city: 'montevideo' };

export default async function BusinessPage() {
  const dishes = SAMPLE.map((slug) => dishBySlug(slug)!);
  const [totals, summaries] = await Promise.all([attempt(() => overview()), Promise.all(dishes.map((dish) => dishSummary(dish, MONTEVIDEO)))]);

  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Para negocios', href: '/negocios' },
        ]}
      />
      <div className="page">
        <Board aria-labelledby="titulo">
          <h1 id="titulo" className="board-title">
            ¿A cuánto lo vende tu competencia?
          </h1>
          <p className="board-intro">
            Antes de cambiar un precio, mirá cuánto cobran los demás por el mismo plato en tu barrio.
            {totals.ok
              ? ` Hoy tenemos ${count(totals.value.products)} productos con precio de ${count(totals.value.vendorsWithMenu)} cartas, y ${count(totals.value.priceChanges)} cambios de precio anotados. Última carta leída: ${seen(totals.value.lastMenuObservedAt).replace('visto ', '')}.`
              : ''}
          </p>

          <section className="board-section" aria-labelledby="mercado">
            <h2 id="mercado">Precio de mercado en Montevideo</h2>
            <p>La mediana es el precio del medio: la mitad de los lugares cobra menos y la otra mitad, más.</p>
            <ul className="enamel-list">
              {dishes.map((dish, index) => {
                const summary = summaries[index];
                return (
                  <li key={dish.slug}>
                    <Link href={`/plato/${dish.slug}/montevideo`}>{dish.name}</Link>
                    <span className="figure tabular">{price(summary?.median)}</span>
                    <span className="meta tabular">
                      {summary && summary.vendors > 0 ? `${count(summary.vendors)} lugares · de ${price(summary.min)} a ${price(summary.max)}` : 'Sin precios recientes'}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="board-section" aria-labelledby="usos">
            <h2 id="usos">Qué podés mirar</h2>
            <div className="prose">
              <p>
                <strong>Tu plato en tu barrio.</strong> Cada plato tiene una página por barrio de Montevideo y por ciudad, con los lugares a menos de 2 km ordenados por precio.
                Empezá por <Link href="/barrios">tu barrio</Link>.
              </p>
              <p>
                <strong>Cómo se mueven los precios.</strong> Volvemos a leer las cartas seguido y anotamos cada cambio. En <Link href="/subas">subas y bajas</Link> ves quién subió
                qué y cuánto.
              </p>
              <p>
                <strong>La carta de cada local.</strong> Cada local tiene su página con la carta completa, sus precios y sus cambios de precio.
              </p>
            </div>
          </section>

          <section className="board-section" aria-labelledby="api">
            <h2 id="api">Los mismos datos, por API</h2>
            <p>
              Búsqueda de productos con filtros por ubicación, precio y descuento, estadísticas por ciudad o por local, cartas completas y cambios de precio, en JSON. La
              documentación es pública (OpenAPI).
            </p>
            <p className="board-foot">
              <span>Especificación OpenAPI en menuapi.digitalshopuy.com/openapi.json.</span>
              <a href={SITE.apiDocs}>Ver la documentación de la API</a>
            </p>
          </section>
        </Board>
      </div>
    </>
  );
}
