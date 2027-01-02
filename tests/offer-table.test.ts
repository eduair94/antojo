import { describe, expect, it } from 'vitest';
import {
  EMPTY_OFFER_FILTERS,
  activeOfferCount,
  filterOffers,
  hasVariants,
  isUnchecked,
  lowestUnitPrice,
  measureFrom,
  nearEnough,
  offerChips,
  offerCities,
  offerDeliveries,
  offerDiets,
  offerFilterNames,
  offerIngredients,
  offerPlace,
  offerQuery,
  offerSorts,
  offersApto,
  offerTest,
  parseOfferFilters,
  photoScore,
  realPhoto,
  stepIndex,
  withCardPrices,
  withMenus,
  type OfferRow,
  type OfferFilters,
} from '@/lib/offer-table';
import type { DietSlug } from '@/lib/taxonomy/schema';

const row = (vendorId: string, price: number, extra: Partial<OfferRow> = {}): OfferRow => ({
  key: `${vendorId}-${price}`,
  source: 'app',
  href: `/local/${vendorId}`,
  vendorId,
  vendor: `Local ${vendorId}`,
  productId: `p-${vendorId}`,
  product: 'Kina roll',
  price,
  ownPrice: null,
  ownHref: null,
  originalPrice: null,
  units: null,
  unitPrice: null,
  image: null,
  observedAt: '2026-12-10T12:00:00Z',
  street: null,
  distanceMeters: null,
  lat: null,
  lng: null,
  delivers: true,
  city: 'montevideo',
  rating: null,
  direct: false,
  order: {},
  look: null,
  ...extra,
});

const rows = [
  row('a', 500, { image: 'https://img/a.jpg', rating: 4.2 }),
  row('a', 300, { product: 'Kina roll x5', units: 5, unitPrice: 60 }),
  row('b', 400, { originalPrice: 500, city: 'maldonado', direct: true }),
  row('c', 450, { vendor: 'Árbol', observedAt: '2026-12-17T12:00:00Z', street: 'Av. Brasil 2900' }),
];

describe('filterOffers', () => {
  it('keeps one line per place, the first in the order', () => {
    const result = filterOffers(rows, EMPTY_OFFER_FILTERS, 'precio');
    expect(result.map((r) => r.key)).toEqual(['a-300', 'b-400', 'c-450']);
  });

  it('lists every line with variantes', () => {
    expect(filterOffers(rows, { ...EMPTY_OFFER_FILTERS, variantes: true }, 'precio')).toHaveLength(4);
  });

  it('sorts both ways, by discount, rating, freshness and name', () => {
    const order = (orden: Parameters<typeof filterOffers>[1]['orden']) => filterOffers(rows, { ...EMPTY_OFFER_FILTERS, orden, variantes: true }, 'precio').map((r) => r.key);
    expect(order('precio-desc')[0]).toBe('a-500');
    expect(order('descuento')[0]).toBe('b-400');
    expect(order('puntaje')[0]).toBe('a-500');
    expect(order('reciente')[0]).toBe('c-450');
    expect(order('unidad')[0]).toBe('a-300');
    expect(order('local')[0]).toBe('c-450');
  });

  it('filters by words without accents, city, price, photo, direct orders and discount', () => {
    const keys = (patch: Partial<typeof EMPTY_OFFER_FILTERS>) => filterOffers(rows, { ...EMPTY_OFFER_FILTERS, variantes: true, ...patch }, 'precio').map((r) => r.key);
    expect(keys({ texto: 'arbol brasil' })).toEqual(['c-450']);
    expect(keys({ ciudad: 'maldonado' })).toEqual(['b-400']);
    expect(keys({ min: 420, max: 480 })).toEqual(['c-450']);
    expect(keys({ foto: true })).toEqual(['a-500']);
    expect(keys({ directo: true })).toEqual(['b-400']);
    const cards = { best: 'Hasta 25\u00a0%', banks: ['Santander'], deals: [] };
    expect([row('a', 100), row('b', 200, { cards })].filter(offerTest({ ...EMPTY_OFFER_FILTERS, tarjeta: true })).map(({ key }) => key)).toEqual(['b-200']);
    expect(parseOfferFilters(new URLSearchParams(offerQuery({ ...EMPTY_OFFER_FILTERS, tarjeta: true }))).tarjeta).toBe(true);
    expect(keys({ oferta: true })).toEqual(['b-400']);
  });
});

describe("the visitor's cards", () => {
  const off = (pct: number, days: number[] | null = null) => ({
    best: '',
    banks: ['Itaú'],
    deals: [{ bank: 'itau', pct, label: `${pct}\u00a0%`, kind: 'credit' as const, cards: ['itau-platinum'], days, daysKnown: true, cap: null }],
  });
  const list = [
    row('a', 300),
    row('b', 400, { cards: off(40) }),
    row('c', 350, { cards: off(50, [4]) }),
    row('d', 500, { originalPrice: 700 }),
    row('e', 600, { cards: { ...off(50), deals: off(50).deals.map((deal) => ({ ...deal, bank: 'oca', cards: [] })) } }),
  ];
  // A Friday.
  const mine = withCardPrices(list, new Set(['itau-platinum']), 5);
  const keys = (rows: OfferRow[], patch: Partial<OfferFilters> = {}) => filterOffers(rows, { ...EMPTY_OFFER_FILTERS, ...patch }, 'precio').map((r) => r.vendorId);

  it('order by what they pay today; a discount of another day changes no order', () => {
    expect(keys(list)).toEqual(['a', 'c', 'b', 'd', 'e']);
    expect(keys(mine)).toEqual(['b', 'a', 'c', 'd', 'e']);
    expect(mine.map((r) => r.card && [r.card.price, r.card.counts])).toEqual([undefined, [240, true], [175, false], undefined, undefined]);
  });

  it('of a chain that gives it at other branches, order nothing', () => {
    const asked = withCardPrices([row('a', 300), row('b', 400, { cards: { ...off(40), ask: true } })], new Set(['itau-platinum']), 5);
    expect(keys(asked)).toEqual(['a', 'b']);
    expect(keys(asked, { max: 250 })).toEqual([]);
    expect(asked[1].card).toMatchObject({ price: 240, counts: false, ask: true });
  });

  it('count in the price range and in the biggest discount', () => {
    expect(keys(mine, { max: 250 })).toEqual(['b']);
    // "Desde $250" is about what the dish costs: a card never takes a line away.
    expect(keys(mine, { min: 250 })).toEqual(['b', 'a', 'c', 'd', 'e']);
    expect(keys(mine, { min: 250, max: 250 })).toEqual(['b']);
    expect(keys(mine, { orden: 'descuento' }).slice(0, 2)).toEqual(['b', 'd']);
  });

  it('"con tarjeta" is then only theirs, whatever the day', () => {
    expect(keys(list, { tarjeta: true })).toEqual(['c', 'b', 'e']);
    expect(keys(mine, { tarjeta: true })).toEqual(['b', 'c']);
  });

  it('with none chosen the rows are the same', () => {
    expect(withCardPrices(list, new Set())).toBe(list);
  });
});

describe("two prices: the app and the place's own menu", () => {
  // b costs 500 on the app and 380 on its own menu; c is a place off the app, read from its own menu.
  const mixed = [
    row('a', 400),
    row('b', 500, { ownPrice: 380, ownHref: '/restaurante/b-1#carta' }),
    row('c', 450, { source: 'carta', vendorId: 'carta:9', key: 'carta-9-1', href: '/restaurante/c-9#carta', delivers: null }),
    row('d', 300, { ownPrice: 360, ownHref: '/restaurante/d-2#carta' }),
  ];
  const keys = (patch: Partial<typeof EMPTY_OFFER_FILTERS>) => filterOffers(mixed, { ...EMPTY_OFFER_FILTERS, ...patch }, 'precio').map((r) => r.key);

  it('ranks every price order by the lowest of the two prices', () => {
    expect(keys({})).toEqual(['d-300', 'b-500', 'a-400', 'carta-9-1']);
    expect(keys({ orden: 'precio-desc' })).toEqual(['carta-9-1', 'a-400', 'b-500', 'd-300']);
  });

  it('breaks ties of the other orders by the lowest price too', () => {
    expect(keys({ orden: 'puntaje' })).toEqual(['d-300', 'b-500', 'a-400', 'carta-9-1']);
  });

  it('reads the price range against the lowest price', () => {
    expect(keys({ max: 390 })).toEqual(['d-300', 'b-500']);
    expect(keys({ min: 390 })).toEqual(['a-400', 'carta-9-1']);
  });

  it('prices a line sold by the piece by its lowest price per piece', () => {
    expect(lowestUnitPrice({ price: 600, ownPrice: 480, units: 6 })).toBe(80);
    expect(lowestUnitPrice({ price: 600, ownPrice: null, units: 6 })).toBe(100);
    expect(lowestUnitPrice({ price: 600, ownPrice: 700, units: null })).toBe(600);
  });

  it('keeps only places known to deliver, or only the others', () => {
    expect(keys({ entrega: 'delivery' })).toEqual(['d-300', 'b-500', 'a-400']);
    expect(keys({ entrega: 'sin' })).toEqual(['carta-9-1']);
    const pickupOnly = [...mixed, row('e', 100, { delivers: false })];
    expect(filterOffers(pickupOnly, { ...EMPTY_OFFER_FILTERS, entrega: 'sin' }, 'precio').map((r) => r.key)).toEqual(['e-100', 'carta-9-1']);
  });

  it('offers the delivery filter only when it would change the list', () => {
    expect(offerDeliveries(mixed)).toEqual(['delivery', 'sin']);
    expect(offerDeliveries(rows)).toEqual([]);
    expect(offerDeliveries(mixed.filter((r) => r.source === 'carta'))).toEqual([]);
  });

  it('keeps the delivery filter in the URL and counts it as a filter', () => {
    const filters = parseOfferFilters(new URLSearchParams('entrega=delivery'));
    expect(filters.entrega).toBe('delivery');
    expect(offerQuery(filters)).toBe('entrega=delivery');
    expect(activeOfferCount(filters)).toBe(1);
    expect(parseOfferFilters(new URLSearchParams('entrega=nope')).entrega).toBeUndefined();
  });
});

describe('diets', () => {
  const stated = [row('a', 500, { diets: ['vegano', 'vegetariano'] }), row('b', 300, { diets: ['sin-tacc'], coeliac: 'no-apto' }), row('c', 400)];

  it('keep the lines that state all of them, and travel in the URL', () => {
    const filters = parseOfferFilters(new URLSearchParams('dieta=vegano,keto'));
    expect(filters.dieta).toEqual(['vegano']);
    expect(offerQuery(filters)).toBe('dieta=vegano');
    expect(activeOfferCount(filters)).toBe(1);
    expect(filterOffers(stated, filters, 'precio').map(({ vendorId }) => vendorId)).toEqual(['a']);
    expect(filterOffers(stated, { ...EMPTY_OFFER_FILTERS, dieta: ['vegano', 'sin-tacc'] }, 'precio')).toEqual([]);
  });

  it('are offered only when some line states them and some does not', () => {
    expect([...offerDiets(stated)].sort()).toEqual(['sin-tacc', 'vegano', 'vegetariano']);
    expect(offerDiets([row('a', 500)])).toEqual([]);
  });

  it('take the lines worth asking about too, and leave the doubt on them only while the filter is on', () => {
    const rows = [row('a', 500, { diets: ['sin-tacc'] }), row('b', 300, { ask: ['vegetariano', 'sin-tacc'] }), row('c', 400)];
    const shown = filterOffers(rows, { ...EMPTY_OFFER_FILTERS, dieta: ['sin-tacc'] }, 'precio');
    expect(shown.map(({ vendorId, diets, ask }) => ({ vendorId, diets, ask }))).toEqual([
      { vendorId: 'b', diets: undefined, ask: ['sin-tacc'] },
      { vendorId: 'a', diets: ['sin-tacc'], ask: undefined },
    ]);
    expect(filterOffers(rows, EMPTY_OFFER_FILTERS, 'precio').some(({ ask }) => ask)).toBe(false);
    expect(offerDiets(rows)).toEqual(['vegetariano', 'sin-tacc']);
  });
});

describe('offer table helpers', () => {
  it('offers only the orders the rows support', () => {
    expect(offerSorts([row('a', 1)])).toEqual(['precio', 'precio-desc', 'reciente', 'local']);
    expect(offerSorts(rows)).toContain('unidad');
    expect(offerSorts(rows)).not.toContain('cerca');
  });

  it('counts places per city and spots places with several lines', () => {
    expect(offerCities(rows)).toEqual([
      { city: 'montevideo', places: 2 },
      { city: 'maldonado', places: 1 },
    ]);
    expect(hasVariants(rows)).toBe(true);
    expect(hasVariants(rows.slice(1))).toBe(false);
  });

  it('round-trips the URL query and ignores unknown values', () => {
    const filters = {
      ...EMPTY_OFFER_FILTERS,
      orden: 'descuento' as const,
      texto: 'kina',
      ciudad: 'montevideo',
      min: 100,
      max: 900,
      foto: true,
      compartir: true,
      con: ['palta', 'salmon'],
    };
    expect(parseOfferFilters(new URLSearchParams(offerQuery(filters)))).toEqual(filters);
    expect(parseOfferFilters(new URLSearchParams('orden=nada&min=-3'))).toEqual(EMPTY_OFFER_FILTERS);
    expect(offerQuery(EMPTY_OFFER_FILTERS)).toBe('');
  });

  it('reports filter names, never the words typed', () => {
    const filters = { ...EMPTY_OFFER_FILTERS, texto: 'mi casa', oferta: true };
    expect(offerFilterNames(filters)).toBe('texto,oferta');
    expect(activeOfferCount(filters)).toBe(2);
  });
});

describe("distance from the visitor's address", () => {
  // Julián Laguna 4658 (Nuevo París) against branches 0.9 km, 2.5 km and 10 km away.
  const casa = { lat: -34.851039, lng: -56.230582 };
  const branches = [
    row('lejos', 200, { lat: -34.9161, lng: -56.156 }),
    row('cerca', 300, { lat: -34.8563, lng: -56.2239 }),
    row('retiro', 250, { lat: -34.8563, lng: -56.2239, delivers: false }),
    row('medio', 260, { lat: -34.8634, lng: -56.2073 }),
    row('sin-punto', 100),
  ];

  it('measures every branch from the address and sorts the closest first, unknown last', () => {
    const measured = measureFrom(branches, casa);
    expect(measured.find((item) => item.vendorId === 'cerca')?.distanceMeters).toBeGreaterThan(700);
    expect(measured.find((item) => item.vendorId === 'cerca')?.distanceMeters).toBeLessThan(1000);
    expect(measured.find((item) => item.vendorId === 'lejos')?.distanceMeters).toBeGreaterThan(9000);
    const order = filterOffers(measured, { ...EMPTY_OFFER_FILTERS, orden: 'cerca' }, 'precio').map((item) => item.vendorId);
    expect(order[0]).toBe('retiro');
    expect(order.at(-1)).toBe('sin-punto');
    expect(offerSorts(measured)).toContain('cerca');
  });

  it('keeps only places within the usual delivery distance that do not only offer pickup', () => {
    const measured = measureFrom(branches, casa);
    const kept = filterOffers(measured, { ...EMPTY_OFFER_FILTERS, cerca: true }, 'precio').map((item) => item.vendorId);
    expect(kept).toEqual(['medio', 'cerca']);
    expect(nearEnough({ distanceMeters: null, delivers: true })).toBe(false);
    expect(parseOfferFilters(new URLSearchParams('cerca=1')).cerca).toBe(true);
    expect(offerQuery({ ...EMPTY_OFFER_FILTERS, cerca: true })).toBe('cerca=1');
    // Unset leaves the choice to the page; "every place" is a choice of its own, and neither is a filter to take off.
    expect(parseOfferFilters(new URLSearchParams('')).cerca).toBeUndefined();
    expect(parseOfferFilters(new URLSearchParams('cerca=0')).cerca).toBe(false);
    expect(offerQuery({ ...EMPTY_OFFER_FILTERS, cerca: false })).toBe('cerca=0');
    expect(activeOfferCount({ ...EMPTY_OFFER_FILTERS, cerca: true })).toBe(0);
  });
});

describe('a list by diet', () => {
  const wanted = { ...EMPTY_OFFER_FILTERS, dieta: ['vegetariano', 'sin-tacc'] as DietSlug[] };
  const fries = [
    row('duda', 100, { ask: ['vegetariano', 'sin-tacc'] }),
    row('media', 150, { diets: ['vegetariano'], ask: ['sin-tacc'] }),
    row('carta', 200, { ask: ['vegetariano', 'sin-tacc'] }),
    row('dice', 400, { diets: ['vegetariano', 'sin-tacc'] }),
    row('no', 50),
  ];
  const menus = { vegetariano: ['carta', 'dice', 'no'], 'sin-tacc': ['carta', 'dice'] };

  it('opens with what menus state, then the places whose menu states it on other lines, then the rest', () => {
    const list = filterOffers(withMenus(fries, menus), wanted, 'dieta');
    expect(list.map((item) => item.vendorId)).toEqual(['dice', 'carta', 'media', 'duda']);
    expect(list.map((item) => item.menuDiets)).toEqual([undefined, ['vegetariano', 'sin-tacc'], undefined, undefined]);
  });

  it('says what a menu has only of the diets left in doubt, and nothing without them', () => {
    expect(withMenus([row('carta', 200, { diets: ['vegetariano'], ask: ['sin-tacc'] })], menus)[0].menuDiets).toEqual(['sin-tacc']);
    expect(withMenus(fries, {})).toBe(fries);
    const onlyGluten = filterOffers(withMenus(fries, menus), { ...wanted, dieta: ['sin-tacc'] }, 'dieta').find((item) => item.vendorId === 'carta');
    expect(onlyGluten).toMatchObject({ ask: ['sin-tacc'], menuDiets: ['sin-tacc'] });
    expect(filterOffers(withMenus(fries, menus), EMPTY_OFFER_FILTERS, 'precio').some((item) => item.menuDiets)).toBe(false);
  });

  it('lists as gluten free the lines with a warning too, after the others, and as "apto celíacos" only what is fit for them', () => {
    const lines = [
      row('avisa', 90, { diets: ['sin-tacc'], coeliac: 'no-apto', kitchen: 'warns' }),
      row('otro plato avisa', 95, { diets: ['vegano', 'sin-tacc'], coeliac: 'apto', kitchen: 'warns' }),
      row('duda que avisa', 40, { ask: ['sin-tacc'], kitchen: 'warns' }),
      row('sin leer', 45, { diets: ['sin-tacc'], coeliac: 'apto', kitchen: 'unread' }),
      row('no dice', 60, { diets: ['sin-tacc'] }),
      row('apto', 400, { diets: ['sin-tacc'], coeliac: 'apto', kitchen: 'clean' }),
      row('carta', 200, { ask: ['sin-tacc'] }),
      row('duda', 50, { ask: ['sin-tacc'] }),
    ];
    const names = (filters: Partial<OfferFilters>) => filterOffers(withMenus(lines, menus), { ...EMPTY_OFFER_FILTERS, ...filters }, 'dieta').map((item) => item.vendorId);
    expect(names({ dieta: ['sin-tacc'] })).toEqual(['sin leer', 'no dice', 'apto', 'avisa', 'otro plato avisa', 'carta', 'duda', 'duda que avisa']);
    expect(names({ dieta: ['sin-tacc'], apto: true })).toEqual(['apto']);
    expect(names({ dieta: ['vegano', 'sin-tacc'], apto: true })).toEqual([]);
    expect(names({ dieta: ['vegano'] })).toEqual(['otro plato avisa']);
    expect(filterOffers(lines, EMPTY_OFFER_FILTERS, 'precio')).toHaveLength(lines.length);
  });

  it('"apto celíacos" travels in the URL, only beside gluten free', () => {
    const filters = parseOfferFilters(new URLSearchParams('dieta=sin-tacc&apto=1'));
    expect(filters.apto).toBe(true);
    expect(offerQuery(filters)).toBe('dieta=sin-tacc&apto=1');
    expect(activeOfferCount(filters)).toBe(2);
    expect(parseOfferFilters(new URLSearchParams('dieta=vegano&apto=1')).apto).toBe(false);
  });

  it('offers "apto celíacos" where every line is without gluten and only some are fit', () => {
    const fit = row('apto', 90, { diets: ['sin-tacc'], coeliac: 'apto', kitchen: 'clean' });
    expect(offerDiets([fit, row('no dice', 90, { diets: ['sin-tacc'], kitchen: 'clean' })])).toEqual([]);
    expect(offersApto([fit, row('no dice', 90, { diets: ['sin-tacc'], kitchen: 'clean' })])).toBe(true);
    expect(offersApto([fit])).toBe(false);
    expect(offersApto([row('no dice', 90, { diets: ['sin-tacc'], kitchen: 'clean' })])).toBe(false);
  });

  it('tells "nobody could check the kitchens" from having none that is fit', () => {
    const lines = [row('sin leer', 45, { diets: ['sin-tacc'], coeliac: 'apto', kitchen: 'unread' }), row('otro', 60)];
    expect(isUnchecked(lines, { apto: true })).toBe(true);
    expect(isUnchecked(lines, { apto: false })).toBe(false);
    expect(isUnchecked([row('avisa', 90, { diets: ['sin-tacc'], coeliac: 'apto', kitchen: 'warns' })], { apto: true })).toBe(false);
    expect(isUnchecked([row('no dice', 90, { diets: ['sin-tacc'], kitchen: 'unread' })], { apto: true })).toBe(false);
  });

  it('offers that order only with a diet chosen', () => {
    expect(offerSorts(fries)).not.toContain('dieta');
    expect(offerSorts(fries, ['sin-tacc'])).toContain('dieta');
  });

  it('tells apart nothing near from nothing at all', () => {
    const far = measureFrom([row('duda', 100, { ask: ['vegetariano', 'sin-tacc'], lat: -34.9161, lng: -56.156 })], { lat: -34.61, lng: -56.25 });
    expect(far.some(offerTest({ ...wanted, cerca: true }))).toBe(false);
    expect(far.some(offerTest(wanted))).toBe(true);
  });
});

describe('offerPlace', () => {
  it("says the street and the distance from the visitor's address", () => {
    expect(offerPlace({ street: 'Guayaquí 2985', distanceMeters: 1240, city: 'montevideo' }, { from: 'Casa' })).toBe('Guayaquí 2985 · a 1,2 km de Casa');
  });

  it('gives the distance alone without an address, else the street', () => {
    expect(offerPlace({ street: 'Guayaquí 2985', distanceMeters: 850, city: null })).toBe('850 m');
    expect(offerPlace({ street: 'Guayaquí 2985', distanceMeters: null, city: null })).toBe('Guayaquí 2985');
  });

  it('adds the city when asked, or says only the city when nothing else is known', () => {
    expect(offerPlace({ street: 'Rambla 1', distanceMeters: null, city: 'punta-del-este' }, { withCity: true })).toBe('Rambla 1, Punta del Este');
    expect(offerPlace({ street: null, distanceMeters: null, city: 'punta-del-este' }, { withCity: true })).toBe('Punta del Este');
    expect(offerPlace({ street: null, distanceMeters: null, city: null }, { withCity: true })).toBeNull();
  });
});

describe('stepIndex', () => {
  it('moves one step inside the list and stops at both ends', () => {
    expect(stepIndex(0, 1, 3)).toBe(1);
    expect(stepIndex(2, 1, 3)).toBeNull();
    expect(stepIndex(0, -1, 3)).toBeNull();
    expect(stepIndex(2, -1, 3)).toBe(1);
  });
});

describe('what the photo shows', () => {
  const look = (kind: 'foto' | 'generica' | 'ilustracion', appeal: number, ingredients: string[] = [], shared = false) => ({ kind, appeal, shared, ingredients });
  const photos = [
    row('real', 400, { image: 'https://img/r.jpg', look: look('foto', 4, ['salmón', 'palta', 'queso crema']) }),
    row('marca', 300, { image: 'https://img/m.jpg', look: look('generica', 5, ['salmón']) }),
    row('compartir', 900, { image: 'https://img/c.jpg', look: look('foto', 3, ['salmón', 'palta'], true) }),
    row('sin-mirar', 350, { image: 'https://img/s.jpg' }),
    row('sin-foto', 200),
  ];
  const keys = (patch: Partial<typeof EMPTY_OFFER_FILTERS>) => filterOffers(photos, { ...EMPTY_OFFER_FILTERS, ...patch }, 'precio').map((r) => r.vendorId);

  it('scores the photo: a real one gets half a point over a brand picture, unseen is average, none is last', () => {
    expect(photoScore(photos[0])).toBe(4.5);
    expect(photoScore(photos[1])).toBe(5);
    expect(photoScore(photos[3])).toBe(3);
    expect(photoScore(photos[4])).toBe(0);
    expect(keys({ orden: 'foto' })).toEqual(['marca', 'real', 'compartir', 'sin-mirar', 'sin-foto']);
  });

  it('"Solo con foto" keeps real photos and photos not looked at yet, not brand pictures', () => {
    expect(realPhoto(photos[1])).toBe(false);
    expect(keys({ foto: true })).toEqual(['sin-mirar', 'real', 'compartir']);
  });

  it('filters portions to share and ingredients in sight, accents aside', () => {
    expect(keys({ compartir: true })).toEqual(['compartir']);
    expect(keys({ con: ['salmon', 'palta'] })).toEqual(['real', 'compartir']);
    expect(activeOfferCount({ ...EMPTY_OFFER_FILTERS, con: ['salmon', 'palta'], compartir: true })).toBe(3);
  });

  it('offers ingredients seen at two places or more, most places first', () => {
    expect(offerIngredients(photos)).toEqual([
      { value: 'salmon', label: 'Salmón', count: 3 },
      { value: 'palta', label: 'Palta', count: 2 },
    ]);
  });

  it('offers "Mejor foto primero" only when some photo was looked at', () => {
    expect(offerSorts(photos)).toContain('foto');
    expect(offerSorts([row('a', 1, { image: 'https://img/a.jpg' })])).not.toContain('foto');
  });
});

describe('the list as a map (vista=mapa)', () => {
  it('lives in the link, and is no filter: it does not count nor reach analytics', () => {
    const filters = parseOfferFilters(new URLSearchParams('max=500&vista=mapa'));
    expect(filters.mapa).toBe(true);
    expect(offerQuery(filters)).toBe('max=500&vista=mapa');
    expect(activeOfferCount(filters)).toBe(1);
    expect(offerFilterNames(filters)).toBe('max');
  });

  it('reads any other view as the list', () => {
    expect(parseOfferFilters(new URLSearchParams('vista=globo')).mapa).toBe(false);
  });
});

describe('offerChips', () => {
  const all: OfferFilters = {
    ...EMPTY_OFFER_FILTERS,
    texto: ' muzza ',
    ciudad: 'montevideo',
    min: 100,
    max: 900,
    entrega: 'delivery',
    foto: true,
    directo: true,
    oferta: true,
    tarjeta: true,
    compartir: true,
    con: ['queso', 'tomate'],
    dieta: ['sin-tacc', 'vegano'],
    apto: true,
    mapa: true,
  };

  it('has one chip for each filter the button counts', () => {
    expect(offerChips(all)).toHaveLength(activeOfferCount(all));
    expect(offerChips(EMPTY_OFFER_FILTERS)).toEqual([]);
  });

  it('takes its own filter off and leaves the map on', () => {
    for (const { key, patch } of offerChips(all)) {
      const left = { ...all, ...patch };
      expect(activeOfferCount(left), key).toBeLessThan(activeOfferCount(all));
      expect(left.mapa, key).toBe(true);
    }
    const queso = offerChips(all).find(({ key }) => key === 'con-queso');
    expect(queso?.patch).toEqual({ con: ['tomate'] });
  });

  it('takes "Apto celíacos" off with "Sin gluten", which it belongs to', () => {
    const chip = offerChips(all).find(({ key }) => key === 'dieta-sin-tacc');
    expect({ ...all, ...chip?.patch }).toMatchObject({ dieta: ['vegano'], apto: false });
  });
});
