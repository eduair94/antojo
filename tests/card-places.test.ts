import { describe, expect, it } from 'vitest';
import type { CardDeal, CardSummary } from '@/lib/card-offers';
import {
  aroundHome,
  cardFacets,
  cardFilterNames,
  cardPin,
  cardQuery,
  countedCards,
  daysFrom,
  dishPrice,
  distinctDeals,
  effectiveCardSort,
  EMPTY_CARD_FILTERS,
  EVERY_BANK,
  inBounds,
  kindOfCuisines,
  listPlaces,
  nameHas,
  openBoard,
  openRows,
  packBoard,
  packRows,
  parseCardFilters,
  placesByDay,
  showcase,
  shortCap,
  sortPlaces,
  type CardPlace,
} from '@/lib/card-places';
import type { OfferRow } from '@/lib/offer-table';

const THURSDAY = 4;
const deal = (extra: Partial<CardDeal> = {}): CardDeal => ({
  bank: 'itau',
  pct: 25,
  label: '25\u00a0%',
  kind: 'credit',
  cards: ['itau-platinum'],
  days: [THURSDAY],
  daysKnown: true,
  cap: null,
  ...extra,
});
const summary = (...deals: CardDeal[]): CardSummary => ({ best: 'Hasta 25\u00a0%', banks: ['Itaú'], deals });
const place = (id: string, extra: Partial<CardPlace> = {}): CardPlace => ({
  id,
  name: `Lugar ${id}`,
  href: `/local/${id}`,
  city: 'montevideo',
  street: 'Rivera 1234',
  lat: -34.9,
  lng: -56.16,
  rating: 4,
  kind: 'restaurant',
  logo: null,
  menu: true,
  cards: summary(deal()),
  ...extra,
});
const row = (vendorId: string, product: string, extra: Partial<OfferRow> = {}): OfferRow =>
  ({
    key: `${vendorId}-${product}`,
    source: 'app',
    href: `/local/${vendorId}`,
    vendorId,
    vendor: `Lugar ${vendorId}`,
    productId: product,
    product,
    price: 400,
    ownPrice: null,
    ownHref: null,
    originalPrice: null,
    units: null,
    unitPrice: null,
    image: 'https://x/foto.jpg',
    look: null,
    observedAt: '2027-01-02T10:00:00Z',
    street: 'Rivera 1234',
    distanceMeters: null,
    lat: -34.9,
    lng: -56.16,
    delivers: true,
    city: 'montevideo',
    rating: 4,
    direct: false,
    order: { channels: [] },
    ...extra,
  }) as unknown as OfferRow;

const ITAU = new Set(['itau']);
const PLATINUM = new Set(['itau-platinum']);
const all = { ids: EVERY_BANK, q: '', tipo: [], from: null, found: null };
const ids = (list: readonly { id: string }[]) => list.map(({ id }) => id);

describe('what travels to the browser', () => {
  it('sends each discount once', () => {
    const places = [place('1'), place('2'), place('3', { cards: summary(deal({ bank: 'oca' })) })];
    const board = packBoard(places);
    expect(board.discounts).toHaveLength(2);
    expect(openBoard(board)).toEqual(places);
  });

  it('sends what the lines of a place repeat once, and no discount nor distance', () => {
    const rows = [row('1', 'Pizza'), row('1', 'Chivito'), row('2', 'Sushi')];
    const packed = packRows(rows.map((one) => ({ ...one, distanceMeters: 300, cards: summary(deal()) })));
    expect(Object.keys(packed.places)).toEqual(['1', '2']);
    expect(JSON.stringify(packed)).not.toMatch(/itau|300/);
    const cards = summary(deal());
    const opened = openRows(packed, (id) => (id === '1' ? cards : undefined));
    expect([...opened.keys()]).toEqual(['1']);
    expect(opened.get('1')).toEqual([
      { ...rows[0], cards },
      { ...rows[1], cards },
    ]);
  });
});

describe('the dishes a place shows', () => {
  it('puts first what people order most and the best photos, and two alike last', () => {
    const look = (appeal: number, kind: 'foto' | 'generica' = 'foto') => ({ kind, appeal, shared: false, ingredients: [] });
    const rows = [
      row('1', 'Papas', { look: look(3) }),
      { ...row('1', 'Chivito al pan', { look: look(4) }), popular: true },
      row('1', 'Promo - Chivito pan x2', { look: look(5) }),
      row('1', 'Lasaña', { image: null }),
      row('1', 'Ñoquis', { look: look(5) }),
      row('1', 'Coca', { look: look(5, 'generica') }),
    ];
    expect(showcase(rows).map(({ product }) => product)).toEqual(['Chivito al pan', 'Ñoquis', 'Papas', 'Coca', 'Lasaña', 'Promo - Chivito pan x2']);
    expect(showcase(rows, 2)).toHaveLength(2);
    expect(showcase(rows)[0]).not.toHaveProperty('popular');
  });
});

describe('the price of a dish', () => {
  const cards = summary(deal());
  it('is exact on the day of the discount with the card named', () => {
    const cost = dishPrice(row('1', 'Pizza', { cards }), PLATINUM, undefined, THURSDAY);
    expect(cost).toMatchObject({ price: 300, without: 400, card: { counts: true } });
  });
  it('is said too for another day or a bank without its card, and does not count', () => {
    expect(dishPrice(row('1', 'Pizza', { cards }), PLATINUM, undefined, 5)).toMatchObject({ price: 300, without: 400, card: { counts: false, deal: { sure: true } } });
    expect(dishPrice(row('1', 'Pizza', { cards }), ITAU, undefined, THURSDAY)).toMatchObject({ price: 300, card: { counts: false, deal: { sure: false } } });
  });
  it('counts on the day chosen, and only what holds then', () => {
    expect(dishPrice(row('1', 'Pizza', { cards }), PLATINUM, THURSDAY, 5)).toMatchObject({ price: 300, card: { counts: true } });
    expect(dishPrice(row('1', 'Pizza', { cards }), PLATINUM, 5, 5)).toEqual({ price: 400, without: null, card: null });
  });
  it('never takes a 2x1 off a price', () => {
    expect(dishPrice(row('1', 'Pizza', { cards: summary(deal({ pct: 50, label: '2x1' })) }), PLATINUM, undefined, THURSDAY).without).toBeNull();
  });
});

describe('the list', () => {
  const places = [
    place('1'),
    place('2', { city: 'salto', kind: 'ice_cream', cards: summary(deal({ bank: 'oca', cards: ['oca-visa'], pct: 30, label: '30\u00a0%', days: null })) }),
    place('3', { name: 'Café Ñandú', kind: null, cards: summary(deal({ daysKnown: false, days: null })) }),
  ];
  it('shows every bank until somebody says theirs', () => {
    expect(countedCards(new Set())).toBe(EVERY_BANK);
    expect(ids(listPlaces(places, all))).toEqual(['1', '2', '3']);
    expect(ids(listPlaces(places, { ...all, ids: countedCards(ITAU) }))).toEqual(['1', '3']);
  });
  it('promises a day only when the source says so', () => {
    expect(ids(listPlaces(places, { ...all, dia: THURSDAY }))).toEqual(['1', '2']);
    expect(placesByDay(places, all)).toEqual([3, 1, 1, 1, 2, 1, 1, 1]);
  });
  it('filters by city and kind', () => {
    expect(ids(listPlaces(places, { ...all, ciudad: 'salto' }))).toEqual(['2']);
    expect(ids(listPlaces(places, { ...all, tipo: ['heladerias', 'restaurantes'] }))).toEqual(['1', '2']);
  });
  it('finds a dish by its lines and a place by its name', () => {
    const found = new Map([['1', [row('1', 'Nandu asado')]]]);
    const list = listPlaces(places, { ...all, q: 'ñandu', found });
    expect(ids(list)).toEqual(['1', '3']);
    expect(list[0].found).toHaveLength(1);
    expect(list[1].found).toBeUndefined();
    expect(listPlaces(places, { ...all, q: 'sushi', found: null })).toEqual([]);
    expect(listPlaces(places, { ...all, q: '%' })).toHaveLength(3);
    expect(nameHas('La Pasiva', 'pasiva la')).toBe(true);
  });
  it('orders by what was asked, places without a menu last', () => {
    const from = { lat: -34.9, lng: -56.16 };
    const list = listPlaces(
      [
        place('0', { menu: false, cards: places[1].cards }),
        { ...places[0], rating: 3 },
        { ...places[1], lat: -31.4, lng: -57.9, rating: 5 },
        place('4', { lat: -34.91, rating: null }),
      ],
      { ...all, from },
    );
    expect(ids(sortPlaces(list, 'descuento', () => 0))).toEqual(['2', '1', '4', '0']);
    expect(ids(sortPlaces(list, 'cerca', () => 0))).toEqual(['1', '4', '2', '0']);
    expect(ids(sortPlaces(list, 'puntaje', () => 0))).toEqual(['2', '1', '4', '0']);
    const found = new Map([
      ['1', [row('1', 'Pizza', { price: 500 })]],
      ['4', [row('4', 'Pizza', { price: 300 })]],
    ]);
    const pizzas = listPlaces([places[0], place('4'), place('5', { name: 'Pizza Uno' })], { ...all, q: 'pizza', found });
    expect(ids(sortPlaces(pizzas, 'precio', ({ price }) => price))).toEqual(['4', '1', '5']);
  });
  it('takes turns between the branches of a chain and the rest, within the same discount', () => {
    const names = ['Heladería La Cigale Pocitos', 'La Cigale', 'Heladería La Cigale Cordón', 'Don Pepe', 'Café Roma'];
    const list = listPlaces(
      [...names.map((name, index) => place(`${index}`, { name, rating: 5 - index / 10 })), place('9', { name: 'Poco', rating: 5, cards: summary(deal({ pct: 10 })) })],
      all,
    );
    expect(ids(sortPlaces(list, 'descuento', () => 0))).toEqual(['0', '3', '4', '1', '2', '9']);
    expect(ids(sortPlaces(list, 'puntaje', () => 0)).slice(0, 3)).toEqual(['0', '9', '1']);
  });
  it('a discount known for other branches goes after the same one for sure', () => {
    const list = listPlaces([place('1', { cards: { ...summary(deal()), ask: true } }), place('2')], all);
    expect(ids(sortPlaces(list, 'descuento', () => 0))).toEqual(['2', '1']);
  });
  it('falls back to an order that exists', () => {
    expect(effectiveCardSort({ q: '' }, false)).toBe('descuento');
    expect(effectiveCardSort({ q: '' }, true)).toBe('cerca');
    expect(effectiveCardSort({ q: '', orden: 'cerca' }, false)).toBe('descuento');
    expect(effectiveCardSort({ q: '', orden: 'precio' }, false)).toBe('descuento');
    expect(effectiveCardSort({ q: 'pizza', orden: 'precio' }, true)).toBe('precio');
    expect(effectiveCardSort({ q: '', orden: 'descuento' }, true)).toBe('descuento');
  });
  it('offers the cities and kinds there are', () => {
    expect(cardFacets(places)).toEqual({
      cities: [
        { value: 'montevideo', label: 'Montevideo', count: 2 },
        { value: 'salto', label: 'Salto', count: 1 },
      ],
      kinds: [
        { value: 'restaurantes', label: 'Restaurantes', count: 1 },
        { value: 'heladerias', label: 'Heladerías', count: 1 },
      ],
    });
    expect(kindOfCuisines(['Postres', 'Helados'])).toBe('ice_cream');
    expect(kindOfCuisines(['toString'])).toBeNull();
    expect(kindOfCuisines()).toBeNull();
  });
  it('says the same number of a bank once', () => {
    const [{ offers }] = listPlaces([place('1', { cards: summary(deal(), deal({ kind: 'debit', cards: ['itau-debito'] }), deal({ pct: 15, label: '15\u00a0%' })) })], all);
    expect(distinctDeals(offers).map(({ pct }) => pct)).toEqual([25, 15]);
  });
});

describe('the URL', () => {
  it('keeps the filters and never the cards', () => {
    const filters = { q: 'pizza', dia: 4, ciudad: 'salto', tipo: ['heladerias'], orden: 'puntaje' as const, mapa: true };
    expect(cardQuery(filters)).toBe('vista=mapa&q=pizza&dia=jue&ciudad=salto&tipo=heladerias&orden=puntaje');
    expect(parseCardFilters(new URLSearchParams(cardQuery(filters)))).toEqual(filters);
    expect(cardQuery(EMPTY_CARD_FILTERS)).toBe('');
    expect(cardFilterNames(filters)).toEqual(['q', 'dia', 'ciudad', 'tipo']);
  });
  it('drops what it does not know', () => {
    expect(parseCardFilters(new URLSearchParams('dia=xx&orden=toString&tipo=licorerias&ciudad=<b>&vista=1'))).toEqual({
      ...EMPTY_CARD_FILTERS,
      dia: undefined,
      ciudad: undefined,
      orden: undefined,
    });
  });
  it('starts the week today', () => {
    expect(daysFrom(6)).toEqual([6, 7, 1, 2, 3, 4, 5]);
  });
});

describe('the map', () => {
  const [one] = listPlaces([place('1')], all);
  it('says the discount, or the cheapest dish found', () => {
    expect(cardPin(one, () => 0)).toMatchObject({ price: null, tag: '25 %', rank: 175 });
    const found = [row('1', 'Pizza', { price: 500 }), row('1', 'Pizzeta', { price: 350 })];
    expect(cardPin({ ...one, found }, ({ price }) => price)).toEqual({ id: '1', lat: one.lat, lng: one.lng, price: 350, hasMenu: true });
    expect(cardPin({ ...one, menu: false }, () => 0).rank).toBe(275);
    // Found by its name, with no dish of those words: its discount, never "$Infinity".
    expect(cardPin({ ...one, found: [] }, () => 0)).toMatchObject({ price: null, tag: '25 %' });
  });
  it('opens around the visitor while something is near', () => {
    const near = { lat: -34.91, lng: -56.17 };
    const places = [one, { lat: -31.4, lng: -57.9 }];
    const around = aroundHome(places, near)!;
    expect(inBounds(one, around)).toBe(true);
    expect(inBounds(places[1], around)).toBe(false);
    expect(aroundHome(places, { lat: -33, lng: -54 })).toBeNull();
    expect(aroundHome(places, null)).toBeNull();
  });
  it('cuts a long limit after its first figure', () => {
    expect(shortCap('Tope de devolución UYU 2.000 por mes en crédito y otros 2.000 en débito')).toBe('Tope de devolución UYU 2.000 por mes…');
    expect(shortCap('Tope de $300 por mes')).toBe('Tope de $300 por mes');
    expect(shortCap('Tope de compra $1500')).toBe('Tope de compra $1500');
    expect(shortCap(null)).toBeNull();
  });
});
