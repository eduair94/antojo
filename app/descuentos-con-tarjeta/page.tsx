import type { Metadata } from 'next';
import { DiscountsExplorer } from '@/components/discounts/discounts-explorer';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { ItemListLd } from '@/components/layout/item-list-ld';
import { Notice, PageHeader } from '@/components/layout/page-header';
import { dishesOf } from '@/lib/card-dishes-data';
import { ALL_CARD_DISCOUNTS } from '@/lib/card-offers';
import { CARD_PLACES_PATH, EVERY_BANK, packBoard, placesByDay, sortPlaces, listPlaces, type PackedRows } from '@/lib/card-places';
import { cardPlaces } from '@/lib/card-places-data';
import { attempt } from '@/lib/data';
import { count } from '@/lib/format';
import { keepLastGood } from '@/lib/keep-last-good';
import { CARD_BANKS } from '@/lib/my-cards';
import { describe, pageMetadata } from '@/lib/seo';

export const revalidate = 1800;

/** Places in the page itself; the browser asks for the rest. */
const FIRST = 12;
const NO_DISHES: PackedRows = { places: {}, lines: [] };

async function loadPlaces() {
  const places = await cardPlaces();
  if (!places) throw new Error('the places with a card discount are not known');
  return places;
}

export async function generateMetadata(): Promise<Metadata> {
  const places = await cardPlaces();
  return pageMetadata({
    title: 'Descuentos con tarjeta para comer en Uruguay',
    description: describe(
      places
        ? `${count(places.length)} restaurantes, cafés y heladerías con descuento, y cuánto sale cada plato con tu tarjeta.`
        : 'Restaurantes, cafés y heladerías con descuento, y cuánto sale cada plato con tu tarjeta.',
      'Itaú, BROU, Santander, Scotiabank, BBVA, OCA y más.',
      'En lista o en el mapa.',
    ),
    path: CARD_PLACES_PATH,
  });
}

export default async function CardDiscountsPage() {
  const read = await attempt(loadPlaces);
  keepLastGood(read);
  const all = read.ok ? sortPlaces(listPlaces(read.value, { ids: EVERY_BANK, q: '', tipo: [], from: null, found: null }), 'descuento', () => 0) : [];
  const first = all.slice(0, FIRST);
  // A page without the dishes still works: the browser asks for them.
  const dishes = await attempt(() => dishesOf(first.map(({ id }) => id)));

  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Descuentos con tarjeta', href: CARD_PLACES_PATH },
        ]}
      />
      <ItemListLd name="Lugares para comer con descuento con tarjeta" path={CARD_PLACES_PATH} items={first.map(({ name, href }) => ({ name, path: href }))} />
      <PageHeader title="Comé con descuento de tu tarjeta" lede="Elegí tus bancos y mirá cuánto sale cada plato, en lista o en el mapa." className="mb-4" />
      {read.ok ? (
        <DiscountsExplorer
          // `offers` and `away` are worked out again in the browser, with the visitor's cards.
          first={packBoard(first.map(({ offers: _offers, away: _away, ...place }) => place))}
          dishes={dishes.ok ? dishes.value : NO_DISHES}
          total={all.length}
          byDay={placesByDay(read.value, { ids: EVERY_BANK, q: '', tipo: [], from: null, found: null })}
        />
      ) : (
        <Notice report>No pudimos leer los descuentos. Probá de nuevo en un rato.</Notice>
      )}
      <p className="mt-10 max-w-3xl text-sm text-muted-foreground">
        Los descuentos son de {CARD_BANKS.length} bancos y tarjetas y los junta{' '}
        <a href={ALL_CARD_DISCOUNTS} className="font-medium text-foreground underline underline-offset-4 hover:text-primary">
          Cambio Uruguay
        </a>
        . Suelen valer al pagar en el local: confirmá el día y el tope con tu banco antes de ir. El precio con tarjeta es una cuenta nuestra sobre el precio de la carta.
      </p>
    </>
  );
}
