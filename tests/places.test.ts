import { describe, expect, it } from 'vitest';
import {
  directoryChips,
  directoryFields,
  directoryHref,
  directoryQuery,
  hoursRows,
  kindBySlug,
  menuHeading,
  parseDirectorySearch,
  placeCategory,
  placeIdFromSlug,
  placePath,
  ratingText,
} from '@/lib/places';

describe('place URLs', () => {
  it('puts a readable name before the Google id and reads the id back', () => {
    const path = placePath({ id: '16917331157756737555', name: 'Tsubo Café y Bar Asiático' });
    expect(path).toBe('/restaurante/tsubo-cafe-y-bar-asiatico-16917331157756737555');
    expect(placeIdFromSlug(path.split('/').pop()!)).toBe('16917331157756737555');
    expect(placeIdFromSlug('16917331157756737555')).toBe('16917331157756737555');
    expect(placeIdFromSlug('tsubo')).toBeNull();
    expect(placePath({ id: '1', name: '¡¡!!' })).toBe('/restaurante/lugar-1');
  });
});

describe('placeCategory', () => {
  it("says what Google says, but never that a shop is the State's", () => {
    expect(placeCategory({ kind: 'liquor_store', category: 'Vinoteca' })).toBe('Vinoteca');
    expect(placeCategory({ kind: 'liquor_store', category: 'Tienda de licores del estado' })).toBe('Licorería');
    expect(placeCategory({ kind: 'cafe', category: null })).toBe('Cafetería');
  });
});

describe('hoursRows', () => {
  it('starts on Monday and folds days with the same hours', () => {
    const same = ['12–3 p. m.', '8 p. m.–12 a. m.'];
    expect(hoursRows({ domingo: ['12–4 p. m.'], lunes: [], martes: same, miércoles: same, jueves: same, viernes: same, sábado: ['8 p. m.–1 a. m.'] })).toEqual([
      { days: 'Lunes', times: 'Cerrado' },
      { days: 'Martes a viernes', times: '12–3 p. m., 8 p. m.–12 a. m.' },
      { days: 'Sábado', times: '8 p. m.–1 a. m.' },
      { days: 'Domingo', times: '12–4 p. m.' },
    ]);
  });

  it('says "y" for two days and returns nothing without hours', () => {
    expect(hoursRows({ lunes: ['9–5'], martes: ['9–5'], miércoles: ['10–2'], jueves: ['10–2'], viernes: ['10–2'], sábado: ['10–2'], domingo: ['10–2'] })[0]).toEqual({
      days: 'Lunes y martes',
      times: '9–5',
    });
    expect(hoursRows(null)).toEqual([]);
    expect(hoursRows({})).toEqual([]);
  });
});

describe('directory search', () => {
  it('parses Spanish parameters and ignores bad ones', () => {
    const search = parseDirectorySearch({ q: 'sushi', ciudad: 'montevideo', tipo: 'pizzerias', fuera: '1', carta: '1', orden: 'populares', pagina: '3' });
    expect(search).toMatchObject({ q: 'sushi', city: 'montevideo', offApp: true, withMenu: true, sort: 'reviews', page: 3 });
    expect(search.kind?.kind).toBe('pizzeria');
    expect(parseDirectorySearch({ q: 'a', ciudad: 'Mont evideo', tipo: 'nope', orden: 'x', pagina: '-1' })).toEqual({
      q: undefined,
      city: undefined,
      kind: undefined,
      offApp: false,
      delivery: false,
      withMenu: false,
      withoutMenu: false,
      sort: 'score',
      page: 1,
    });
  });

  it('round-trips through the URL and maps to the catalog query', () => {
    const search = parseDirectorySearch({ ciudad: 'salto', tipo: 'bares', fuera: '1', carta: '1', orden: 'nombre', pagina: '2' });
    expect(directoryHref(search)).toBe('/restaurantes?ciudad=salto&tipo=bares&fuera=1&carta=1&orden=nombre&pagina=2');
    expect(parseDirectorySearch(Object.fromEntries(new URL(`https://x${directoryHref(search)}`).searchParams))).toEqual(search);
    expect(directoryHref({})).toBe('/restaurantes');
    expect(directoryQuery(search, 24)).toEqual({ q: undefined, city: 'salto', kinds: ['bar'], onApp: false, hasMenu: true, sort: 'name', page: 2, limit: 24 });
    expect(kindBySlug('heladerias')?.label).toBe('Heladerías');
  });
});

describe('directory controls', () => {
  const search = parseDirectorySearch({ q: 'sushi', ciudad: 'salto', tipo: 'bares', envio: '1', carta: '1', orden: 'nombre', pagina: '4' });

  it('gives each chosen filter a link that takes only it off and goes back to the first page', () => {
    expect(directoryChips(search)).toEqual([
      { key: 'ciudad', label: 'Salto', removeHref: '/restaurantes?q=sushi&tipo=bares&envio=1&carta=1&orden=nombre' },
      { key: 'tipo', label: 'Bares', removeHref: '/restaurantes?q=sushi&ciudad=salto&envio=1&carta=1&orden=nombre' },
      { key: 'envio', label: 'Con delivery', removeHref: '/restaurantes?q=sushi&ciudad=salto&tipo=bares&carta=1&orden=nombre' },
      { key: 'carta', label: 'Con carta y precios', removeHref: '/restaurantes?q=sushi&ciudad=salto&tipo=bares&envio=1&orden=nombre' },
    ]);
    expect(directoryChips(parseDirectorySearch({ q: 'sushi', orden: 'nombre' }))).toEqual([]);
    expect(directoryChips(parseDirectorySearch({ fuera: '1', sincarta: '1' })).map((chip) => chip.key)).toEqual(['fuera', 'sincarta']);
  });

  it('carries the rest of the search in a form that changes one thing, without the page', () => {
    expect(directoryFields(search, ['orden'])).toEqual([
      ['q', 'sushi'],
      ['ciudad', 'salto'],
      ['tipo', 'bares'],
      ['envio', '1'],
      ['carta', '1'],
    ]);
  });
});

describe('directory menu filter', () => {
  it('asks for places with no menu here: none of their own and not on the apps', () => {
    const search = parseDirectorySearch({ sincarta: '1', envio: '1', ciudad: 'juanico' });
    expect(search).toMatchObject({ withMenu: false, withoutMenu: true, delivery: false });
    expect(directoryHref(search)).toBe('/restaurantes?ciudad=juanico&sincarta=1');
    expect(directoryQuery(search, 24)).toMatchObject({ onApp: false, hasMenu: false });
  });

  it('lets "with a menu" win when both are asked', () => {
    const search = parseDirectorySearch({ carta: '1', sincarta: '1' });
    expect(search).toMatchObject({ withMenu: true, withoutMenu: false });
    expect(directoryQuery(search, 24).hasMenu).toBe(true);
  });
});

describe('directory delivery filter', () => {
  it('asks the catalog for places with a delivery-app branch', () => {
    const search = parseDirectorySearch({ envio: '1', ciudad: 'salto' });
    expect(search.delivery).toBe(true);
    expect(directoryHref(search)).toBe('/restaurantes?ciudad=salto&envio=1');
    expect(directoryQuery(search, 24).onApp).toBe(true);
  });

  it('gives way to "not on the apps": both together would match nothing', () => {
    const search = parseDirectorySearch({ envio: '1', fuera: '1' });
    expect(search).toMatchObject({ offApp: true, delivery: false });
    expect(directoryHref(search)).toBe('/restaurantes?fuera=1');
    expect(directoryQuery(search, 24).onApp).toBe(false);
  });
});

describe('menuHeading', () => {
  it('says "menú", "lista de precios" and the place, as people search for it', () => {
    expect(menuHeading('Ombú Bar ')).toBe('Menú y lista de precios de Ombú Bar');
    expect(menuHeading('El Berretín')).toBe('Menú y lista de precios de El Berretín');
  });
});

describe('ratingText', () => {
  it('writes the rating with one decimal and the count', () => {
    expect(ratingText(4.6, 1835)).toBe('4,6 (1.835)');
    expect(ratingText(4, null)).toBe('4,0');
    expect(ratingText(null, 10)).toBeNull();
    expect(ratingText(0, 0)).toBeNull();
  });
});
