import { describe, expect, it } from 'vitest';
import type { Zone } from '@/lib/catalog';
import { namedLinks, nothingFound, searchCity } from '@/lib/search-named';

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
  it('reads well for an address and for a point', () => {
    expect(nothingFound({ q: 'x', place: { label: 'tu dirección', delivery: true }, filtered: true, listed: false })).toBe(
      'Con esos filtros no hay nada de «x» en las cartas para delivery cerca de tu dirección.',
    );
    expect(nothingFound({ place: { label: 'cerca tuyo' }, filtered: true, listed: false })).toBe('No hay productos en las cartas para delivery cerca tuyo con esos filtros.');
  });
});
