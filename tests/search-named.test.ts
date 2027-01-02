import { describe, expect, it } from 'vitest';
import type { Zone } from '@/lib/catalog';
import { dishOfChain, mayNamePlace, namedLinks, nothingFound, placesNamed, searchCity } from '@/lib/search-named';
import { commonDishNames, findDishes } from '@/lib/taxonomy';

const zone = (id: string, name: string, kind: string): Zone => ({ id, name, kind, city: id.split('/')[0], lat: 0, lng: 0 });
const ZONES = [
  zone('canelones/centro', 'Centro', 'neighborhood'),
  zone('montevideo/centro', 'Centro', 'neighborhood'),
  zone('montevideo/pocitos', 'Pocitos', 'neighborhood'),
  zone('punta-del-este', 'Punta del Este', 'city'),
];
const hrefs = (q: string, city = 'montevideo') => namedLinks(q, ZONES, city).map(({ href }) => href);

describe('namedLinks', () => {
  it('takes a barrio or a city to its page and its menus, however it is typed', () => {
    expect(hrefs('pocitos')).toEqual(['/barrio/pocitos', '/buscar?zona=pocitos']);
    expect(hrefs('PUNTA del este')).toEqual(['/ciudad/punta-del-este', '/buscar?zona=punta-del-este']);
  });

  it('puts Montevideo first among barrios of one name', () => {
    expect(hrefs('centro')[0]).toBe('/barrio/centro');
    expect(hrefs('centro')).toContain('/barrio/centro-canelones');
  });

  it('takes a kind of place to its page, in the city of the search', () => {
    expect(hrefs('heladería')).toEqual(['/restaurantes/montevideo/heladerias']);
    expect(hrefs('comida rápida')).toEqual(['/restaurantes/montevideo/comida-rapida']);
    expect(hrefs('parrilladas')).toEqual(['/restaurantes/montevideo/parrillas']);
    expect(hrefs('licorerías')).toEqual(['/restaurantes?ciudad=montevideo&tipo=licorerias']);
    expect(hrefs('bares', 'salto')).toEqual(['/restaurantes?ciudad=salto&tipo=bares']);
  });

  it('takes a chain to its page, but not one of its branches or products', () => {
    expect(hrefs('la pasiva')).toEqual(['/cadena/la-pasiva']);
    expect(hrefs('mcdonalds')).toEqual(['/cadena/mcdonalds']);
    expect(hrefs('grido almendrado')).toEqual([]);
  });

  it('leaves dishes alone', () => {
    for (const dish of ['chivito', 'pizza', 'milanesa en pocitos', '', 'té']) expect(hrefs(dish)).toEqual([]);
  });
});

// 2026-12-31: "Chivito la pasiva" found nothing and only offered "Chivito".
describe('dishOfChain', () => {
  const href = (q: string) => dishOfChain(q, (words) => findDishes({ q: words }, 1).length)?.href ?? null;

  it('takes a dish wanted from a chain to the page of the chain, in either order', () => {
    expect(href('Chivito la pasiva')).toBe('/cadena/la-pasiva');
    expect(href('la pasiva chivito')).toBe('/cadena/la-pasiva');
    expect(href('helado de grido')).toBe('/cadena/grido');
    expect(href("hamburguesa mcdonald's")).toBe('/cadena/mcdonalds');
  });

  it('does not take a condiment or a way to serve coffee for a chain', () => {
    for (const q of ['papas con mostaza', 'pancho con mostaza', 'lomo a la mostaza', 'vinagreta mostaza', 'ensalada mostaza', 'capuccino freddo', 'espresso freddo'])
      expect(href(q), q).toBeNull();
  });

  it('leaves alone a dish, a chain by itself, its branches and what is no food', () => {
    for (const q of ['chivito', 'la pasiva', 'La Pasiva Pocitos', 'pollo a la mostaza', 'milanesa mostaza', 'medialunas calentitas', 'zzzz grido', ''])
      expect(href(q), q).toBeNull();
  });
});

// 2026-12-29: 9 of 9 restaurants searched by name got "No encontramos", and the site had a page for 8 of them.
describe('placesNamed', () => {
  const at = (name: string, city = 'montevideo') => ({ name, city });
  const names = (q: string, places: ReturnType<typeof at>[], dishes: string[] = [], city = 'montevideo') => placesNamed(q, places, dishes, city).map(({ name }) => name);

  it('finds a restaurant by its name, however it is typed', () => {
    expect(names('sui yuan', [at('Sui Yuan')])).toEqual(['Sui Yuan']);
    expect(names('CASA próa', [at('CASA PROA', 'punta-del-este')])).toEqual(['CASA PROA']);
    expect(names('mojito resto', [at('Mojito Resto', 'la-paloma')], ['Mojito', 'Mojito de menta'])).toEqual(['Mojito Resto']);
    expect(names('puche', [at('Puche - Hamburguesas Y Papas')], ['Capuchino'])).toEqual(['Puche - Hamburguesas Y Papas']);
  });

  it('puts the exact name first, then the city of the search, and leaves out a name that only mentions it', () => {
    const perlas = [
      at('Rotisería Perla Negra', 'rocha'),
      at('Pizzería La Perla'),
      at('Café y Perla'),
      at('La Perla del Cabo', 'rocha'),
      at('Perla del Sur'),
      at('La Perla', 'canelones'),
    ];
    expect(names('la perla', [...perlas, at('Bar Tito y Perla')])).toEqual([
      'Pizzería La Perla',
      'Café y Perla',
      'La Perla',
      'Perla del Sur',
      'Rotisería Perla Negra',
      'La Perla del Cabo',
    ]);
    expect(names('cocina pedro', [at('La Cocina de Pedro Prado'), at('La cocina de Pedro')])).toEqual(['La cocina de Pedro', 'La Cocina de Pedro Prado']);
  });

  it('asks nothing for a dish or a kind of place, and offers no place that only shares a word with a dish', () => {
    expect(mayNamePlace('pizza', ['Pizza', 'Pizza muzzarella'])).toBe(false);
    expect(mayNamePlace('milanesas napolitanas', ['Milanesa napolitana'])).toBe(false);
    expect(mayNamePlace('bar', [])).toBe(false);
    expect(mayNamePlace('de la', [])).toBe(false);
    expect(mayNamePlace('sui yuan', [])).toBe(true);
    expect(names('pizza', [at('Pizza Al Paso')], ['Pizza'])).toEqual([]);
    expect(names('tokyo', [at('Tokyo Ramen House'), at('Tokyo')], ['Roll Tokyo'])).toEqual(['Tokyo']);
    expect(names('papa', [at('Casa de Papa'), at('La parrilla de papá'), at('Papá')], ['Papas fritas'])).toEqual(['Papá']);
    expect(names('bar castro', [at('Bar Castrobo')])).toEqual([]);
  });

  it('finds a place by its short name when only its own dish has it too, on the real list of dishes', () => {
    const real = (q: string, ...places: string[]) =>
      names(
        q,
        places.map((name) => at(name)),
        commonDishNames(q),
      );
    expect(real('facal', 'Bar Facal')).toEqual(['Bar Facal']);
    expect(real('papa', 'Casa de Papa', 'La parrilla de papá')).toEqual([]);
    for (const dish of ['pizza', 'chivito', 'milanesa', 'empanadas', 'sushi', 'hamburguesa']) expect(mayNamePlace(dish, commonDishNames(dish)), dish).toBe(false);
  });
});

describe('searchCity', () => {
  const zones = [
    { ...ZONES[1], lat: -34.9, lng: -56.19 },
    { ...ZONES[3], id: 'salto', city: 'salto', lat: -31.383, lng: -57.96 },
  ];
  it("is the zone's city, or the closest one to the visitor's address", () => {
    expect(searchCity({ location: {}, zoneId: 'canelones/centro' }, zones)).toBe('canelones');
    expect(searchCity({ location: { lat: -31.39, lng: -57.95 } }, zones)).toBe('salto');
    expect(searchCity({ location: { lat: -33, lng: -54 } }, zones)).toBe('montevideo');
    expect(searchCity({ location: { lat: -31.39, lng: -57.95 } }, [])).toBe('montevideo');
  });
});

describe('nothingFound', () => {
  const montevideo = { label: 'Montevideo', zoneId: 'montevideo' };
  it('blames the filters when there are any: the words may well be on a menu', () => {
    expect(nothingFound({ q: 'almuerzo', place: montevideo, filtered: true, listed: true })).toBe(
      'Con esos filtros no hay nada de «almuerzo» en las cartas para delivery de Montevideo.',
    );
  });
  it('says the words are not there only when no menu lists them', () => {
    expect(nothingFound({ q: 'cevapi', place: montevideo, filtered: false, listed: false })).toBe('No encontramos «cevapi» en las cartas para delivery de Montevideo.');
    expect(nothingFound({ q: 'almuerzo', place: montevideo, filtered: false, listed: true })).toBe(
      '«almuerzo» aparece en las cartas para delivery de Montevideo, pero no como un plato.',
    );
  });
  it('says how far it looked when the filters were not checked on every line', () => {
    expect(nothingFound({ q: 'pizza', place: montevideo, filtered: true, listed: false, onlyFirst: 300 })).toBe(
      'Entre los primeros 300 resultados de «pizza» en las cartas para delivery de Montevideo no hay nada con esos filtros.',
    );
  });
  it('reads well for an address and for a point', () => {
    expect(nothingFound({ q: 'x', place: { label: 'tu dirección', delivery: true }, filtered: true, listed: false })).toBe(
      'Con esos filtros no hay nada de «x» en las cartas para delivery cerca de tu dirección.',
    );
    expect(nothingFound({ place: { label: 'cerca tuyo' }, filtered: true, listed: false })).toBe('No hay productos en las cartas para delivery cerca tuyo con esos filtros.');
  });
});
