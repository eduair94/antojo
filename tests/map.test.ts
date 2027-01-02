import { describe, expect, it } from 'vitest';
import type { Place, PlaceProductHit, ProductHit, Vendor } from '@/lib/catalog';
import {
  MONTEVIDEO_POINT,
  activeFilters,
  addressMove,
  filterPins,
  hasMapSearch,
  mapHref,
  paddingWithin,
  parseMapState,
  pinLabel,
  pinsFrame,
  pinsFromHits,
  pinsFromPlaces,
  pinsFromRows,
  radiusForView,
  sortPins,
  submitSearch,
  type MapPin,
} from '@/lib/map';
import type { OfferRow } from '@/lib/offer-table';

const vendor = (id: string, extra: Partial<Vendor> = {}): Vendor => ({
  id,
  name: `Local ${id}`,
  city: 'montevideo',
  url: null,
  address: null,
  lat: -34.9,
  lng: -56.16,
  distanceMeters: 500,
  rating: 4.5,
  ratingCount: 10,
  deliveryMethods: ['DeliveryModeOwnFleet'],
  logo: null,
  menuObservedAt: null,
  menuProducts: 10,
  ...extra,
});

const hit = (vendorId: string, price: number, extra: Partial<Vendor> = {}, discountPct: number | null = null): ProductHit => ({
  vendor: vendor(vendorId, extra),
  product: {
    id: `${vendorId}-${price}`,
    name: `Milanesa ${price}`,
    description: null,
    section: null,
    price,
    originalPrice: null,
    discountPct,
    currency: 'UYU',
    available: true,
    hasOptions: false,
    mostOrdered: false,
    image: null,
    observedAt: '2026-12-19T00:00:00Z',
  },
});

const place = (id: string): Place => ({
  id,
  name: `Resto ${id}`,
  kind: 'restaurant',
  category: null,
  address: null,
  street: null,
  city: 'montevideo',
  cityName: 'Montevideo',
  department: null,
  lat: -34.91,
  lng: -56.17,
  distanceMeters: 900,
  rating: null,
  ratingCount: null,
  priceRange: null,
  phone: null,
  website: null,
  instagram: null,
  vendorIds: [],
  closed: null,
});

const placeHit = (id: string, price: number, currency: 'UYU' | 'USD' = 'UYU'): PlaceProductHit => ({
  place: place(id),
  branches: 1,
  product: {
    id: `${id}-${price}`,
    section: null,
    name: 'Milanesa al plato',
    description: null,
    price,
    currency,
    units: null,
    unitPrice: null,
    verified: true,
    sourceUrl: 'https://example.com',
    seenAt: '2026-12-19T00:00:00Z',
    firstSeenAt: '2026-12-19T00:00:00Z',
    previousPrice: null,
  },
});

const opts = { direct: (v: Vendor) => v.id === 'b', placeHref: (p: Place) => `/restaurante/${p.id}` };

const pin = (id: string, extra: Partial<MapPin> = {}): MapPin => ({
  id,
  source: 'app',
  name: id,
  lat: -34.9,
  lng: -56.16,
  price: 400,
  appPrice: null,
  product: 'Milanesa',
  distance: 100,
  rating: null,
  href: `/local/${id}`,
  image: null,
  direct: false,
  delivery: true,
  pickup: false,
  discount: null,
  ...extra,
});

describe('parseMapState', () => {
  it('reads words the catalog cannot search, and prices it cannot read, as it does on /buscar', () => {
    expect(parseMapState({ q: '%%%' }).q).toBeUndefined();
    expect(parseMapState({ q: 'de la' }).q).toBeUndefined();
    expect(parseMapState({ q: 'pizza  con   queso' }).q).toBe('pizza con queso');
    expect(parseMapState({ max: '1e99' }).max).toBe(1_000_000);
  });

  it('defaults to Montevideo, 3 km, nearest first', () => {
    const state = parseMapState({});
    expect(state).toMatchObject({ lat: MONTEVIDEO_POINT.lat, lng: MONTEVIDEO_POINT.lng, located: false, radio: 3, orden: 'cerca', oferta: false, directo: false, abierto: false });
  });

  it('ignores a point outside Uruguay and an unknown radius', () => {
    const state = parseMapState({ lat: '10', lng: '10', radio: '7' });
    expect(state).toMatchObject({ lat: MONTEVIDEO_POINT.lat, located: false, radio: 3 });
  });

  it('reads every filter', () => {
    const state = parseMapState({
      q: ' milanesa ',
      lat: '-34.88',
      lng: '-56.10',
      radio: '5',
      orden: 'barato',
      max: '500',
      modo: 'retiro',
      oferta: '1',
      directo: '1',
      abierto: '1',
    });
    expect(state).toEqual({
      q: 'milanesa',
      dieta: [],
      apto: false,
      lugares: false,
      lat: -34.88,
      lng: -56.1,
      located: true,
      radio: 5,
      orden: 'barato',
      max: 500,
      modo: 'retiro',
      oferta: true,
      directo: true,
      abierto: true,
    });
  });

  it('round-trips through mapHref', () => {
    const state = parseMapState({ plato: 'milanesa-napolitana', lat: '-34.881234', lng: '-56.101234', radio: '2', max: '300', abierto: '1' });
    const href = mapHref(state);
    expect(href).toBe('/mapa?plato=milanesa-napolitana&lat=-34.8812&lng=-56.1012&radio=2&max=300&abierto=1');
    expect(parseMapState(Object.fromEntries(new URL(href, 'https://x').searchParams))).toEqual({ ...state, lat: -34.8812, lng: -56.1012 });
  });

  it('leaves defaults and an unlocated point out of the link', () => {
    expect(mapHref(parseMapState({ q: 'pizza' }))).toBe('/mapa?q=pizza');
    expect(mapHref({})).toBe('/mapa');
  });
});

describe('a diet on the map', () => {
  it('is a search by itself, wins over "every place" and goes with a dish', () => {
    const state = parseMapState({ dieta: 'sin-tacc,vegano,keto', lugares: '1' });
    expect(state.lugares).toBe(false);
    expect([...state.dieta].sort()).toEqual(['sin-tacc', 'vegano']);
    expect(hasMapSearch(state)).toBe(true);
    expect(mapHref(parseMapState({ q: 'pizza', dieta: 'sin-tacc' }))).toBe('/mapa?q=pizza&dieta=sin-tacc');
    expect(mapHref(parseMapState({ dieta: 'sin-tacc', apto: '1' }))).toBe('/mapa?dieta=sin-tacc&apto=1');
    expect(parseMapState({ dieta: 'vegano', apto: '1' }).apto).toBe(false);
    expect(activeFilters(state)).toEqual(['dieta']);
  });

  it('shows on the pin what the line says to people with coeliac disease', () => {
    const line = hit('a', 450);
    line.product.name = 'Pizza sin gluten';
    line.product.description = 'No apta para celíacos';
    expect(pinsFromHits([line], [], opts)[0]).toMatchObject({ diets: ['sin-tacc'], coeliac: 'no-apto' });
    expect(pinsFromHits([line], [], { ...opts, kitchenOf: () => 'warns' })[0].kitchen).toBe('warns');
    expect(pinsFromHits([hit('b', 450)], [], opts)[0]).not.toHaveProperty('diets');
  });
});

describe('pinsFromHits', () => {
  it('makes one pin per place with its cheapest line', () => {
    const pins = pinsFromHits([hit('a', 450), hit('a', 390), hit('b', 500)], [], opts);
    expect(pins).toHaveLength(2);
    expect(pins.find((p) => p.id === 'app:a')).toMatchObject({ price: 390, product: 'Milanesa 390', href: '/local/a', direct: false, delivery: true, pickup: false });
    expect(pins.find((p) => p.id === 'app:b')?.direct).toBe(true);
  });

  it('drops lines without coordinates or price and own-site menus in dollars', () => {
    const noPoint = hit('c', 300, { lat: null, lng: null });
    const noPrice = { ...hit('d', 300), product: { ...hit('d', 300).product, price: null } };
    const pins = pinsFromHits([noPoint, noPrice], [placeHit('p', 20, 'USD'), placeHit('q', 520), placeHit('q', 480)], opts);
    expect(pins.map((p) => p.id)).toEqual(['carta:q']);
    expect(pins[0]).toMatchObject({ source: 'carta', price: 480, href: '/restaurante/q', delivery: null, pickup: null });
  });

  it('puts the lower of the two prices on the pin when the place publishes its own menu', () => {
    // a: 390 on the app, 350 on its own menu. b: 500 on the app, 560 on its own menu.
    const ownPrice = ({ product, vendor }: ProductHit) => (vendor.id === 'a' && product.price === 390 ? 350 : vendor.id === 'b' ? 560 : null);
    const pins = pinsFromHits([hit('a', 450), hit('a', 390), hit('b', 500)], [], { ...opts, ownPrice });
    expect(pins.find((p) => p.id === 'app:a')).toMatchObject({ price: 350, appPrice: 390, product: 'Milanesa 390' });
    expect(pins.find((p) => p.id === 'app:b')).toMatchObject({ price: 500, appPrice: null });
  });

  it('has no app price to compare without own menus', () => {
    expect(pinsFromHits([hit('a', 450)], [placeHit('q', 480)], opts).map((p) => p.appPrice)).toEqual([null, null]);
  });

  it('keeps the best discount of a place', () => {
    const pins = pinsFromHits([hit('a', 400, {}, 10), hit('a', 380, {}, 25)], [], opts);
    expect(pins[0].discount).toBe(25);
  });
});

describe('filterPins', () => {
  it('hides pins from a less restrictive search while the strict answer is loading', () => {
    const previous = [
      pin('checked', { coeliac: 'apto', kitchen: 'clean' }),
      pin('warning', { coeliac: 'apto', kitchen: 'warns' }),
      pin('unknown', { coeliac: 'apto', kitchen: 'unread' }),
      pin('no claim', { kitchen: 'clean' }),
    ];
    expect(filterPins(previous, parseMapState({ dieta: 'sin-tacc' })).pins).toHaveLength(4);
    expect(filterPins(previous, parseMapState({ dieta: 'sin-tacc', apto: '1' })).pins.map((p) => p.id)).toEqual(['checked']);
  });

  const pins = [
    pin('a', { price: 250, discount: 20, direct: true }),
    pin('b', { price: 350, pickup: true, delivery: false }),
    pin('c', { price: 900, source: 'carta', delivery: null, pickup: null }),
  ];

  it('applies price, discount, direct and mode', () => {
    const base = parseMapState({});
    expect(filterPins(pins, { ...base, max: 300 }).pins.map((p) => p.id)).toEqual(['a']);
    expect(filterPins(pins, { ...base, oferta: true }).pins.map((p) => p.id)).toEqual(['a']);
    expect(filterPins(pins, { ...base, directo: true }).pins.map((p) => p.id)).toEqual(['a']);
    expect(filterPins(pins, { ...base, modo: 'retiro' }).pins.map((p) => p.id)).toEqual(['b']);
    expect(filterPins(pins, { ...base, modo: 'delivery' }).pins.map((p) => p.id)).toEqual(['a']);
  });

  it('hides places without known hours while "abierto" is on, counting unpublished and not-yet-read apart', () => {
    const state = { ...parseMapState({}), abierto: true };
    const result = filterPins(
      pins,
      state,
      new Map([
        ['a', true],
        ['b', false],
      ]),
    );
    expect(result).toEqual({ pins: [pins[0]], unknownHours: 0, unread: 1 });
    expect(
      filterPins(
        pins,
        state,
        new Map([
          ['a', true],
          ['b', false],
          ['c', null],
        ]),
      ),
    ).toEqual({ pins: [pins[0]], unknownHours: 1, unread: 0 });
  });
});

describe('sortPins', () => {
  it('orders by distance or by price', () => {
    const list = [pin('far', { distance: 900, price: 100 }), pin('near', { distance: 50, price: 500 })];
    expect(sortPins(list, 'cerca').map((p) => p.id)).toEqual(['near', 'far']);
    expect(sortPins(list, 'barato').map((p) => p.id)).toEqual(['far', 'near']);
  });
});

describe('radiusForView', () => {
  const center = { lat: -34.9, lng: -56.16 };
  // ~0.009° of latitude ≈ 1 km.
  it('picks the smallest radius that covers most of the view', () => {
    expect(radiusForView(center, { lat: -34.9 - 0.0108, lng: -56.16 })).toBe(1);
    expect(radiusForView(center, { lat: -34.9 - 0.036, lng: -56.16 })).toBe(3);
    expect(radiusForView(center, { lat: -34.9 - 0.27, lng: -56.16 })).toBe(10);
  });
});

describe('activeFilters', () => {
  it('names the filters in use', () => {
    expect(activeFilters({ ...parseMapState({}), max: 500, abierto: true, modo: 'delivery' })).toEqual(['max', 'modo', 'abierto']);
  });
});

describe('parseMapState point precision', () => {
  it('rounds the point to about 10 m, so nearby searches share the catalog cache', () => {
    const state = parseMapState({ lat: '-34.9105123', lng: '-56.1500987' });
    expect(state.lat).toBe(-34.9105);
    expect(state.lng).toBe(-56.1501);
  });
});

describe('addressMove', () => {
  const home = { id: 'casa', lat: -34.9, lng: -56.16 };
  it('starts at the saved address unless the link names a point', () => {
    expect(addressMove(undefined, home, false)).toEqual({ move: true, seen: 'casa' });
    expect(addressMove(undefined, home, true)).toEqual({ move: false, seen: 'casa' });
    expect(addressMove(undefined, null, true)).toEqual({ move: false, seen: null });
  });
  it('moves when another address is chosen later, even if the page opened without one', () => {
    expect(addressMove(null, home, true)).toEqual({ move: true, seen: 'casa' });
    expect(addressMove('trabajo', home, true)).toEqual({ move: true, seen: 'casa' });
  });
  it('stays put for the same address and when the address is cleared', () => {
    expect(addressMove('casa', home, false)).toEqual({ move: false, seen: 'casa' });
    expect(addressMove('casa', null, false)).toEqual({ move: false, seen: null });
  });
});

describe('places shown for themselves (lugares)', () => {
  it('parses and links the mode, and a dish wins over it', () => {
    const state = parseMapState({ lugares: '1', lat: '-34.569', lng: '-56.177', radio: '20' });
    expect(state).toMatchObject({ lugares: true, radio: 20, located: true });
    expect(mapHref(state)).toBe('/mapa?lugares=1&lat=-34.569&lng=-56.177&radio=20');
    expect(parseMapState({ lugares: '1', plato: 'pizza-muzzarella' }).lugares).toBe(false);
    expect(parseMapState({ lugares: '1', q: 'sushi' }).lugares).toBe(false);
  });

  it('makes one unpriced pin per place, saying whether it has a menu', () => {
    const withMenu = { ...place('1'), menuItems: 12, phone: '+59899111222' };
    const onApp = { ...place('2'), vendorIds: ['77'] };
    const bare = { ...place('3'), category: 'Pizzería' };
    const pins = pinsFromPlaces([withMenu, onApp, bare], { placeHref: (p) => `/restaurante/${p.id}`, kindLabel: () => 'Restaurante' });
    expect(pins.map((p) => [p.id, p.source, p.price, p.hasMenu, p.product, p.direct])).toEqual([
      ['carta:1', 'lugar', null, true, 'Restaurante', true],
      ['carta:2', 'lugar', null, true, 'Restaurante', false],
      ['carta:3', 'lugar', null, false, 'Pizzería', false],
    ]);
    expect(pins[2].noPhone).toBe(true);
    const format = (value: number) => `$ ${value}`;
    expect(pins.map((p) => pinLabel(p, format))).toEqual(['Carta', 'Carta', 'Sin carta']);
    expect(pinLabel({ price: 450, hasMenu: undefined }, format)).toBe('$ 450');
  });

  it('keeps unpriced pins through price filters and sorts them after priced ones', () => {
    const unpriced = pin('carta:9', { source: 'lugar', price: null, distance: 100 });
    const priced = pin('app:1', { price: 400, distance: 900 });
    const state = parseMapState({ max: '300' });
    expect(filterPins([unpriced, priced], state).pins.map((p) => p.id)).toEqual(['carta:9']);
    expect(sortPins([unpriced, priced], 'barato').map((p) => p.id)).toEqual(['app:1', 'carta:9']);
  });

  it('never widens a moved map past 10 km by itself', () => {
    expect(radiusForView({ lat: -34.9, lng: -56.16 }, { lat: -34.9 - 0.5, lng: -56.16 })).toBe(10);
  });
});

describe('submitSearch', () => {
  const plain = parseMapState({});

  it('searches the typed text and drops the chosen dish', () => {
    const state = parseMapState({ plato: 'milanesa-napolitana' });
    expect(submitSearch('  sushi ', state)).toEqual({ kind: 'search', state: { ...state, q: 'sushi', plato: undefined, lugares: false } });
  });

  it('repeats the current search when the box is empty, never clears it', () => {
    const dish = parseMapState({ plato: 'milanesa-napolitana' });
    expect(submitSearch('', dish)).toEqual({ kind: 'search', state: dish });
    const text = parseMapState({ q: 'pizza' });
    expect(submitSearch('   ', text)).toEqual({ kind: 'search', state: text });
  });

  it('asks for something to search instead of doing nothing', () => {
    expect(submitSearch('', plain)).toEqual({ kind: 'hint', message: 'Escribí qué querés comer o elegí uno de abajo.' });
    expect(submitSearch('m', plain)).toEqual({ kind: 'hint', message: 'Escribí al menos 2 letras.' });
    expect(submitSearch('m', parseMapState({ q: 'pizza' }))).toEqual({ kind: 'hint', message: 'Escribí al menos 2 letras.' });
  });

  it('repeats the list of places when the box is empty, and leaves it for a typed text', () => {
    const places = parseMapState({ lugares: '1' });
    expect(submitSearch('', places)).toEqual({ kind: 'search', state: places });
    expect(submitSearch('pizza', places)).toEqual({ kind: 'search', state: { ...places, q: 'pizza', plato: undefined, lugares: false } });
  });
});

describe('pinsFromRows', () => {
  const line = (vendorId: string, price: number, extra: Partial<OfferRow> = {}) =>
    ({
      key: `${vendorId}-${price}`,
      source: 'app',
      href: `/local/${vendorId}`,
      vendorId,
      vendor: `Local ${vendorId}`,
      product: 'Chivito',
      price,
      ownPrice: null,
      originalPrice: null,
      lat: -34.9,
      lng: -56.16,
      distanceMeters: null,
      rating: null,
      image: null,
      direct: false,
      delivers: true,
      ...extra,
    }) as OfferRow;

  it('makes one pin per place, with its cheapest line, and answers the line of each', () => {
    const { pins, rowOf } = pinsFromRows([line('a', 500), line('b', 450), line('a', 300)]);
    expect(pins.map(({ id, price }) => [id, price])).toEqual([
      ['a', 300],
      ['b', 450],
    ]);
    expect(rowOf.get('a')?.key).toBe('a-300');
  });

  it('puts on the tag the lowest of the two prices, as the list does', () => {
    const { pins, rowOf } = pinsFromRows([line('a', 500, { ownPrice: 380 }), line('a', 400)]);
    expect(pins[0].price).toBe(380);
    expect(rowOf.get('a')?.key).toBe('a-500');
  });

  it('counts the places without a point once each, and not the ones another line places', () => {
    const nowhere = { lat: null, lng: null };
    const { pins, unplaced } = pinsFromRows([line('a', 1, nowhere), line('a', 2, nowhere), line('b', 1, nowhere), line('b', 2)]);
    expect(pins.map(({ id }) => id)).toEqual(['b']);
    expect(unplaced).toBe(1);
  });
});

describe('paddingWithin', () => {
  const padding = { top: 40, bottom: 430, left: 40, right: 40 };
  it('leaves a tall map as it is', () => expect(paddingWithin(padding, 700)).toEqual(padding));
  it('keeps the chosen pin inside a short one', () => {
    const { top, bottom } = paddingWithin(padding, 384);
    // Where the map puts the pin: the middle of what is not covered.
    expect((top + 384 - bottom) / 2).toBe(60);
  });
});

describe('pinsFrame', () => {
  const near = (count: number, lat: number, lng: number) => Array.from({ length: count }, (_, index) => ({ lat: lat + (index % 5) * 0.005, lng: lng + (index % 7) * 0.005 }));

  it('has no frame without places', () => {
    expect(pinsFrame([])).toBeNull();
  });

  it('frames one place on itself', () => {
    expect(pinsFrame([{ lat: -34.9, lng: -56.1 }])).toEqual({ west: -56.1, east: -56.1, south: -34.9, north: -34.9 });
  });

  it('leaves out one place far from all the others', () => {
    const frame = pinsFrame([...near(30, -34.9, -56.18), { lat: -31.38, lng: -57.96 }])!;
    expect(frame.north).toBeLessThan(-34.8);
    expect(frame.west).toBeGreaterThan(-56.2);
  });

  it('opens where most of the places are, though many are elsewhere', () => {
    const frame = pinsFrame([...near(60, -34.9, -56.18), ...near(20, -31.38, -57.96), ...near(20, -34.92, -54.95)])!;
    expect(frame.north).toBeLessThan(-34.8);
    expect(frame.east).toBeLessThan(-56);
  });

  it('shows the country for a dish sold all over it', () => {
    const frame = pinsFrame([...near(3, -34.9, -56.18), ...near(3, -31.38, -57.96), ...near(3, -34.92, -54.95), ...near(3, -32.32, -58.08)])!;
    expect(frame.north).toBeGreaterThan(-32);
    expect(frame.east).toBeGreaterThan(-55);
  });

  it('shows both of two places far apart', () => {
    const frame = pinsFrame([
      { lat: -34.9, lng: -56.18 },
      { lat: -31.38, lng: -57.96 },
    ])!;
    expect([frame.south, frame.north]).toEqual([-34.9, -31.38]);
  });
});
