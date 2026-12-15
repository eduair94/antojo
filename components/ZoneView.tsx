import Link from 'next/link';
import { Board, DishBoard } from './Board';
import { Breadcrumbs } from './Breadcrumbs';
import type { Zone } from '@/lib/catalog';
import { dishSummary } from '@/lib/data';
import { DISHES, dishBySlug } from '@/lib/dishes';
import { zoneLabel, zoneLocation, zonePath, zoneSlug } from '@/lib/location';

/** Dishes painted as stalls on a place's page; the rest go as links. */
const FEATURED = ['milanesa-napolitana', 'chivito-al-pan', 'pizza-muzzarella', 'hamburguesa', 'empanadas', 'milanesa-al-pan', 'rolls-de-sushi', 'ravioles'];

/** A city or barrio: what the main dishes cost there, and links to every dish in that place. */
export async function ZoneView({ zone, parent }: { zone: Zone; parent?: { name: string; href: string } }) {
  const location = zoneLocation(zone);
  const featured = FEATURED.map((slug) => dishBySlug(slug)!);
  const summaries = await Promise.all(featured.map((dish) => dishSummary(dish, location)));
  const isBarrio = zone.kind !== 'city';
  const scope = isBarrio ? `a 2 km de ${zone.name}` : `en ${zone.name}`;
  const slug = zoneSlug(zone);

  return (
    <>
      <Breadcrumbs
        items={[{ name: 'Inicio', href: '/' }, { name: 'Barrios y ciudades', href: '/barrios' }, ...(parent ? [parent] : []), { name: zone.name, href: zonePath(zone) }]}
      />
      <div className="page">
        <Board aria-labelledby="zona">
          <h1 id="zona" className="board-title">
            Comer en {zoneLabel(zone)}
          </h1>
          <p className="board-intro">
            Precio de mercado de cada plato {scope}: cuántos lugares lo venden, desde cuánto y la mediana. Entrá a un plato para ver los lugares ordenados por precio.
          </p>
          <form className="search search--compact" action="/buscar" method="get" role="search">
            <input type="hidden" name="zona" value={slug} />
            <label className="search__field search__field--dish">
              <span className="visually-hidden">Plato</span>
              <input type="search" name="q" placeholder={`Buscar un plato ${scope}`} required minLength={2} maxLength={80} enterKeyHint="search" />
            </label>
            <button type="submit" className="button-ember search__submit">
              Buscar
            </button>
          </form>
        </Board>

        <section className="hall-section" aria-labelledby="destacados">
          <h2 id="destacados" className="hall-heading">
            Los clásicos {scope}
          </h2>
          <ul className="stalls">
            {featured.map((dish, index) => (
              <li key={dish.slug}>
                <DishBoard dish={dish} summary={summaries[index]} href={`/plato/${dish.slug}/${slug}`} />
              </li>
            ))}
          </ul>
        </section>

        <section className="hall-section" aria-labelledby="todos">
          <h2 id="todos" className="hall-heading">
            Todos los platos {scope}
          </h2>
          <ul className="chip-list">
            {DISHES.filter((dish) => !FEATURED.includes(dish.slug)).map((dish) => (
              <li key={dish.slug}>
                <Link href={`/plato/${dish.slug}/${slug}`}>{dish.name}</Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
