import { describe, expect, it } from 'vitest';
import type { Place, PlaceProductHit, ProductHit } from '@/lib/catalog';
import { warnedMenus } from '@/lib/coeliac-menus';
import {
  EMPTY_DIET_FILTERS,
  dietChips,
  dietCities,
  dietFacets,
  dietFilterNames,
  dietHref,
  dietMenus,
  dietPlaces,
  dietQuery,
  dietShortlist,
  filterDietPlaces,
  middlePoint,
  parseDietFilters,
  withoutDietFilters,
  type DietFilters,
  type DietSources,
} from '@/lib/diet-places';
import { dietOptions, dietPlacesHref } from '@/lib/diet-pages';
import { placePath } from '@/lib/places';
import type { DietSlug } from '@/lib/taxonomy/schema';

const POCITOS = { slug: 'pocitos', name: 'Pocitos', lat: -34.91, lng: -56.15 };

type Vendor = Partial<ProductHit['vendor']>;
const line = (id: string, name: string, price: number, extra: { section?: string; description?: string } = {}, vendor: Vendor = {}) =>
  ({
    product: { id: `${id}-${name}`, name, price, section: null, description: null, ...extra },
    vendor: {
      id,
      name: `Local ${id}`,
      city: 'montevideo',
      lat: -34.9101,
      lng: -56.1501,
      address: { street: 'Benito Blanco 1' },
      deliveryMethods: ['DELIVERY'],
      menuProducts: 100,
      ...vendor,
    },
  }) as unknown as ProductHit;
const place = (id: string, extra: Partial<Place> = {}) =>
  ({
    id,
    name: `Lugar ${id}`,
    kind: 'restaurant',
    city: 'salto',
    street: 'Uruguay 10',
    lat: -31.38,
    lng: -57.96,
    rating: 4.5,
    vendorIds: [],
    closed: null,
    menuItems: 50,
    ...extra,
  }) as unknown as Place;
const own = (at: Place, name: string, price: number, currency = 'UYU', extra: object = {}) =>
  ({ product: { id: `${at.id}-${name}`, name, price, currency, section: null, description: null, ...extra }, place: at }) as unknown as PlaceProductHit;

const lists = (sources: Partial<DietSources>) =>
  dietPlaces({
    lines: [],
    own: [],
    listed: [],
    dedicated: { vegano: [], vegetariano: [], 'sin-tacc': [] },
    barrios: [POCITOS],
    warned: warnedMenus([], []),
    isFood: ({ name }) => name !== 'Cerveza sin gluten',
    ...sources,
  });

describe('dietPlaces', () => {
  it('opens the menu that states the selected diet when two menus give the same dish different labels', () => {
    const at = place('77', { vendorIds: ['1'] });
    const found = lists({
      lines: [line('1', 'Pizza', 400, { section: 'Vegano' })],
      own: [own(at, 'Pizza', 450, 'UYU', { section: 'Sin gluten' })],
    });
    expect(found['sin-tacc'][0].path).toBe(placePath(at));
    expect(found.vegano[0].path).toBe('/local/1');
  });

  it('lists a place under the diets its lines state, with where it is and what it charges', () => {
    const { vegano, vegetariano, 'sin-tacc': glutenFree } = lists({ lines: [line('1', 'Milanesa vegana', 400), line('1', 'Pizza sin gluten', 500)] });
    expect(vegano).toEqual([
      {
        id: 'app:1',
        path: '/local/1',
        name: 'Local 1',
        logo: null,
        city: 'montevideo',
        street: 'Benito Blanco 1',
        zones: ['montevideo', 'pocitos'],
        lat: -34.9101,
        lng: -56.1501,
        kind: null,
        rating: null,
        delivers: true,
        options: 1,
        also: ['vegetariano', 'sin-tacc'],
        examples: [{ name: 'Milanesa vegana', price: 400 }],
      },
    ]);
    expect(vegetariano[0].options).toBe(1);
    expect(glutenFree[0].examples).toEqual([{ name: 'Pizza sin gluten', price: 500 }]);
  });

  it('shows the logo of the app, else the one of its Instagram', () => {
    const listed = [place('g1', { vendorIds: ['1'], logo: 'instagram.jpg' }), place('g2', { vendorIds: ['2'], logo: 'instagram.jpg' })];
    const { vegano } = lists({ lines: [line('1', 'Milanesa vegana', 400, {}, { logo: 'app.jpg' }), line('2', 'Milanesa vegana', 400)], listed });
    expect(Object.fromEntries(vegano.map(({ id, logo }) => [id, logo]))).toEqual({ 'app:1': 'app.jpg', 'app:2': 'instagram.jpg' });
  });

  it('leaves out what is not food, what has no price on the app and a line of a mixed section', () => {
    expect(
      lists({ lines: [line('1', 'Cerveza sin gluten', 200), line('2', 'Pan sin gluten', 0), line('3', 'Medialuna', 90, { section: 'Dulces & sin gluten' })] })['sin-tacc'],
    ).toEqual([]);
  });

  it('carries what the menu warns people with coeliac disease, and a warning wins over a promise', () => {
    const found = lists({
      lines: [
        line('1', 'Brownie sin gluten', 100, { description: 'No apto celíacos' }),
        line('1', 'Pizza vegana sin gluten', 300, { description: 'Apta para celíacos' }),
        line('2', 'Torta sin gluten', 180, { description: 'Puede contener trazas de gluten' }),
        line('2', 'Torta sin gluten', 200, { section: 'Postres', description: 'Apta para celíacos' }),
        line('3', 'Pizza sin gluten', 300, { description: 'Apta para celíacos' }),
      ],
    });
    expect(found['sin-tacc'].map(({ id, options, apt, warned }) => [id, options, apt, warned])).toEqual([
      ['app:1', 2, undefined, true],
      ['app:2', 1, undefined, true],
      ['app:3', 1, 1, undefined],
    ]);
    expect(found['sin-tacc'].map(({ examples }) => examples.map(({ coeliac }) => coeliac))).toEqual([['no-apto', undefined], ['trazas'], [undefined]]);
    // Where it is marked as having the other diet, the warning goes with it.
    expect(found.vegano).toMatchObject([{ id: 'app:1', also: ['vegetariano', 'sin-tacc'], warned: true }]);
  });

  it('warns of a business that does it on another of its menus, also one Google calls gluten free', () => {
    const cafe = place('g', { name: 'YinYang Café', city: 'montevideo', lat: -34.9101, lng: -56.1501 });
    const linked = place('h', { vendorIds: ['7'] });
    const warned = warnedMenus(
      [
        line('6', 'Maicena', 90, { description: 'Sin gluten, puede contener contaminación cruzada' }, { name: 'Yin Yang' }),
        line('7', 'Chipá', 90, { description: 'Posible contaminación cruzada' }),
      ],
      [],
    );
    const found = lists({
      own: [own(cafe, 'Alfajor sin gluten', 90), own(cafe, 'Alfajor vegano', 90), own(place('ok'), 'Pan sin gluten', 90)],
      dedicated: { vegano: [], vegetariano: [], 'sin-tacc': [linked, cafe] },
      warned,
    });
    expect(Object.fromEntries(found['sin-tacc'].map(({ id, warned }) => [id, warned]))).toEqual({ 'carta:g': true, 'carta:h': true, 'carta:ok': undefined });
  });

  it('never gives the price of the ordinary dish to the one that states the diet', () => {
    const {
      vegano,
      vegetariano,
      'sin-tacc': glutenFree,
    } = lists({
      lines: [
        line('1', 'Medialuna', 60, { section: 'Panadería' }),
        line('1', 'Medialuna', 140, { section: 'Sin gluten' }),
        line('1', 'Wok', 500, { section: 'Veganos' }),
        line('1', 'Wok', 300, { section: 'Vegetarianos' }),
      ],
    });
    expect(glutenFree[0]).toMatchObject({ options: 1, examples: [{ name: 'Medialuna', price: 140 }] });
    expect(vegano[0].examples).toEqual([{ name: 'Wok', price: 500 }]);
    expect(vegetariano[0].examples).toEqual([{ name: 'Wok', price: 300 }]);
  });

  it('joins a place with its branch on the app, and counts a dish of both menus once', () => {
    const google = place('g', { city: 'montevideo', vendorIds: ['1'], kind: 'cafe' });
    const { vegano } = lists({ lines: [line('1', 'Wok vegano', 400)], own: [own(google, 'Wok Vegano', 350), own(google, 'Tarta vegana', 10, 'USD')], listed: [google] });
    expect(vegano).toHaveLength(1);
    expect(vegano[0]).toMatchObject({ id: 'app:1', kind: 'cafeterias', rating: 4.5, options: 2 });
    expect(vegano[0].examples).toEqual([
      { name: 'Wok vegano', price: 350 },
      { name: 'Tarta vegana', price: null },
    ]);
  });

  it('leads to the menu that has the options: a place on the app may write them only on its own', () => {
    const google = place('g', { city: 'montevideo', vendorIds: ['1'] });
    const found = lists({
      lines: [line('1', 'Wok vegano', 400)],
      own: [own(google, 'Wok vegano', 350), own(google, 'Pan sin gluten', 90)],
      listed: [google],
    });
    expect(found.vegano[0].path).toBe('/local/1');
    expect(found['sin-tacc'][0]).toMatchObject({ id: 'app:1', path: placePath(google) });
  });

  it('puts first the places about that food: by Google, by their name or by nearly their whole menu', () => {
    const whole = Array.from({ length: 5 }, (_, index) => line('menu', `Plato vegano ${index}`, 100, {}, { menuProducts: 6 }));
    const some = Array.from({ length: 9 }, (_, index) => line('some', `Plato vegano ${index}`, 100));
    const { vegano, vegetariano } = lists({
      lines: [...some, ...whole, line('name', 'Tofu vegano', 100, {}, { name: 'Todo Vegano' })],
      dedicated: { vegano: [place('g'), place('gone', { closed: 'permanent' })], vegetariano: [], 'sin-tacc': [] },
    });
    expect(vegano.map(({ id, dedicated }) => [id, dedicated ?? false])).toEqual([
      ['app:menu', true],
      ['app:name', true],
      ['carta:g', true],
      ['app:some', false],
    ]);
    // Without a menu here it is listed all the same, with nothing to show.
    expect(vegano[2]).toMatchObject({ options: 0, examples: [], delivers: null });
    expect(vegetariano.map(({ id }) => id)).toContain('carta:g');
  });

  it('says when the catalog cut the lines of a place, and shows first the lines that say it in their name', () => {
    const many = Array.from({ length: 20 }, (_, index) => line('1', `Pan ${index}`, 100, { section: 'Sin gluten' }));
    const [found] = lists({ lines: [...many, line('1', 'Budín sin gluten', 90)] })['sin-tacc'];
    expect(found.more).toBe(true);
    expect(found.examples[0].name).toBe('Budín sin gluten');
  });
});

describe('the places for a dish list by diet', () => {
  const found = lists({
    lines: [
      line('both', 'Tarta vegetariana', 300),
      line('both', 'Pan sin gluten', 90),
      line('near', 'Wok vegano sin gluten', 400, {}, { lat: -34.6, lng: -56.25 }),
      line('gluten', 'Pan sin gluten', 90),
      line('apt', 'Pan sin gluten', 90, { description: 'Apto celíacos' }),
      line('warned', 'Ensalada vegana sin gluten', 200, { description: 'No apta para celíacos' }),
      line('some', 'Pan sin gluten', 90),
      line('some', 'Brownie sin gluten', 90, { description: 'Puede contener trazas de gluten' }),
      line('green', 'Tarta vegetariana', 300),
    ],
    dedicated: { vegano: [], vegetariano: [], 'sin-tacc': [place('nomenu')] },
  });

  it('have every diet on their menu, the nearest first, and only those fit for people with coeliac disease when asked', () => {
    const at = { lat: -34.61, lng: -56.25 };
    const ids = (dieta: DietSlug[], from: typeof at | null, apto = false) => dietShortlist(found, { dieta, apto }, from, 6).map(({ id }) => id);
    expect(ids(['vegetariano', 'sin-tacc'], at)).toEqual(['app:near', 'app:both', 'app:warned']);
    expect(dietShortlist(found, { dieta: ['vegetariano', 'sin-tacc'] }, at, 1)).toHaveLength(1);
    expect(ids(['vegano', 'sin-tacc'], null).sort()).toEqual(['app:near', 'app:warned']);
    expect(ids(['sin-tacc'], at, true)).toEqual(['app:apt']);
    expect(ids([], at)).toEqual([]);
  });

  it('are known by the id of a row of a dish', () => {
    const menus = dietMenus(found);
    expect([...menus['sin-tacc']!].sort()).toEqual(['apt', 'both', 'gluten', 'near', 'some', 'warned']);
    expect([...menus.vegetariano!].sort()).toEqual(['both', 'green', 'near', 'warned']);
  });

  it('have a page, with the parameters it reads', () => {
    expect(dietPlacesHref(['vegetariano'])).toBe('/vegetariano');
    expect(dietPlacesHref(['vegetariano', 'sin-tacc'])).toBe('/sin-gluten?tambien=vegetariano');
    const href = dietPlacesHref(['vegano', 'vegetariano', 'sin-tacc'], { near: true, apto: true })!;
    expect(parseDietFilters(new URLSearchParams(href.split('?')[1]))).toMatchObject({ tambien: ['vegano'], apto: true, orden: 'cerca' });
    expect(dietPlacesHref([])).toBeNull();
    expect(dietOptions(['vegano', 'vegetariano', 'sin-tacc'])).toBe('opciones veganas y sin gluten');
    expect(dietOptions(['vegano', 'sin-tacc'], true)).toBe('opciones veganas y aptas para celíacos');
  });
});

describe('the filters of a diet page', () => {
  const { vegetariano } = lists({
    lines: [
      line('1', 'Milanesa vegana', 400),
      line('1', 'Canelones vegetarianos', 450),
      line('2', 'Tarta vegetariana', 300, {}, { name: 'Lo de Ana', city: 'salto', lat: -31.38, lng: -57.96, deliveryMethods: [] }),
    ],
    own: [own(place('g', { vendorIds: [] }), 'Wok vegetariano', 380)],
  });
  const ids = (filters: Partial<DietFilters>, from: { lat: number; lng: number } | null = null) =>
    filterDietPlaces(vegetariano, { ...EMPTY_DIET_FILTERS, ...filters }, from).map(({ id }) => id);

  it('keep the places that pass every one', () => {
    expect(ids({})).toEqual(['app:1', 'carta:g', 'app:2']);
    expect(ids({ zona: ['pocitos'] })).toEqual(['app:1']);
    expect(ids({ zona: ['salto', 'pocitos'] })).toHaveLength(3);
    expect(ids({ tipo: ['restaurantes'] })).toEqual(['carta:g']);
    expect(ids({ tambien: ['vegano'] })).toEqual(['app:1']);
    expect(ids({ entrega: true })).toEqual(['app:1']);
    expect(ids({ texto: 'ANA salto' })).toEqual(['app:2']);
    expect(ids({ texto: 'canelones' })).toEqual(['app:1']);
  });

  it('put the closest first only when there is an address', () => {
    expect(ids({ orden: 'cerca' }, { lat: -31.38, lng: -57.96 }).at(-1)).toBe('app:1');
    expect(ids({ orden: 'cerca' })).toEqual(ids({}));
  });

  it('"apto celíacos" needs the menu to say so and to warn of nothing', () => {
    const { 'sin-tacc': glutenFree } = lists({
      lines: [
        line('1', 'Pizza sin gluten', 100, { description: 'Apta para celíacos' }),
        line('2', 'Pizza sin gluten', 100, { description: 'Apta para celíacos' }),
        line('2', 'Torta sin gluten', 100, { description: 'No apta para celíacos' }),
        line('3', 'Pizza sin gluten', 100),
      ],
    });
    expect(filterDietPlaces(glutenFree, { ...EMPTY_DIET_FILTERS, apto: true }, null).map(({ id }) => id)).toEqual(['app:1']);
    expect(dietFacets(glutenFree, {})).toMatchObject({ apt: true, dedicated: false });
  });

  it('travel in the URL and drop what is not one of theirs', () => {
    const query = 'texto=wok&zona=pocitos,salto&tipo=cafeterias&tambien=vegano&apto=1&orden=cerca';
    const filters = parseDietFilters(new URLSearchParams(query));
    expect(decodeURIComponent(dietQuery(filters))).toBe(query);
    expect(dietQuery(parseDietFilters(new URLSearchParams('zona=<b>&tipo=nada&tambien=keto&orden=x')))).toBe('');
    expect(dietFilterNames(filters)).toEqual(['texto', 'zona', 'tipo', 'tambien', 'apto']);
    expect(dietQuery(withoutDietFilters(filters))).toBe('orden=cerca');
    expect(dietHref('sin-tacc', { zona: ['salto'] })).toBe('/sin-gluten?zona=salto');
    expect(dietHref('vegano')).toBe('/vegano');
  });

  it('open the map in the middle of their places', () => {
    const at = (lat: number | null, lng: number | null) => ({ ...vegetariano[0], lat, lng });
    expect(middlePoint([at(-31.38, -57.96), at(-31.4, -57.9), at(-31.39, -57.95), at(null, null)])).toEqual({ lat: -31.39, lng: -57.95 });
    expect(middlePoint([at(null, null)])).toBeNull();
  });

  it('are chips that take one value off', () => {
    const chips = dietChips({ ...EMPTY_DIET_FILTERS, zona: ['pocitos', 'salto'], tambien: ['vegano'], entrega: true }, { pocitos: 'Pocitos' });
    expect(chips.map(({ label }) => label)).toEqual(['Pocitos', 'Salto', 'También vegano', 'Con delivery']);
    expect(chips[0].remove).toEqual({ zona: ['salto'] });
  });

  it('offer only what changes the list', () => {
    const facets = dietFacets(vegetariano, { pocitos: 'Pocitos' });
    expect(facets.zones).toEqual([
      { value: 'salto', label: 'Salto', count: 2 },
      { value: 'montevideo', label: 'Montevideo', count: 1 },
      { value: 'pocitos', label: 'Pocitos', count: 1 },
    ]);
    expect(facets).toMatchObject({ also: ['vegano'], dedicated: false, apt: false, delivery: true });
    expect(dietCities(vegetariano)).toEqual([
      { city: 'salto', places: 2 },
      { city: 'montevideo', places: 1 },
    ]);
  });
});
