import { describe, expect, it } from 'vitest';
import {
  EMPTY_OFFER_FILTERS,
  activeOfferCount,
  filterOffers,
  hasVariants,
  measureFrom,
  nearEnough,
  offerCities,
  offerFilterNames,
  offerPlace,
  offerQuery,
  offerSorts,
  parseOfferFilters,
  stepIndex,
  type OfferRow,
} from '@/lib/offer-table';

const row = (vendorId: string, price: number, extra: Partial<OfferRow> = {}): OfferRow => ({
  key: `${vendorId}-${price}`,
  vendorId,
  vendor: `Local ${vendorId}`,
  product: 'Kina roll',
  price,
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
    expect(keys({ oferta: true })).toEqual(['b-400']);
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
    const filters = { ...EMPTY_OFFER_FILTERS, orden: 'descuento' as const, texto: 'kina', ciudad: 'montevideo', min: 100, max: 900, foto: true };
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
