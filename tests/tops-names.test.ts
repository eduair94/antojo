import { describe, expect, it } from 'vitest';
import type { CatalogBranch, CatalogPlace, CatalogPlaces, ResolvedName } from '../scripts/tops/common';
import { nameId } from '../scripts/tops/common';
import { entities, entityKey, withoutNamesakes } from '../scripts/tops/entities';
import { NameIndex, nameGroups } from '../scripts/tops/names';

const place = (id: string, name: string, extra: Partial<CatalogPlace> = {}): CatalogPlace => ({
  id,
  name,
  kind: 'burger',
  city: 'Montevideo',
  street: null,
  rating: 4.5,
  ratingCount: 100,
  vendorIds: [],
  closed: null,
  instagram: null,
  logo: null,
  menuItems: 0,
  menuSearch: null,
  lat: -34.9,
  lng: -56.16,
  ...extra,
});
const branch = (id: string, name: string, menuProducts: number): CatalogBranch => ({
  id,
  name,
  city: 'montevideo',
  rating: null,
  ratingCount: null,
  menuProducts,
  logo: null,
  lat: null,
  lng: null,
  deliveryMethods: [],
});
const catalog: CatalogPlaces = {
  places: [
    place('1', 'HDP Smash Burger'),
    place('2', 'Rudy Burgers', { vendorIds: ['r1'] }),
    place('3', 'TBV - The Burger Vilas Pocitos'),
    place('4', 'Panadería Rudio', { kind: 'bakery' }),
  ],
  vendors: [branch('r1', 'Rudy Burgers Pocitos', 20), branch('h1', 'Hdp - Casa Central', 6)],
};
const index = new NameIndex(nameGroups(catalog));
const proposed = (name: string) => index.candidates(name, 10).flatMap((group) => [...group.placeIds, ...group.vendorIds]);

describe('places proposed for a written name', () => {
  it('finds them by their own word, in both catalogs', () => {
    expect(proposed('hdp')).toEqual(expect.arrayContaining(['1', 'h1']));
    expect(proposed('lo de rudy')).toEqual(expect.arrayContaining(['2']));
  });

  it('finds them by their initials', () => {
    expect(proposed('TBV')).toContain('3');
  });
});

describe('names that are the same business', () => {
  const local = (name: string, placeIds: string[] = [], vendorIds: string[] = []): ResolvedName => ({ name, status: 'local', placeIds, vendorIds });
  const names = {
    rudy: local('Rudy Burgers', ['2'], ['r1']),
    'rudy burgers': local('Rudy Burgers', ['2']),
    cacho: local('Cacho'),
    'cacho burgers': local('Cacho Burgers'),
    'rudy burgers.': local('Rudy  Burgers.'),
    'lo de rudy': local('Lo de Rudy'),
    centro: { ...local('Centro'), status: 'ninguno' as const },
  };
  const result = entities(names, (key) => (key === 'cacho burgers' ? 9 : 1));

  it('share a place of the catalog', () => expect(result.get('rudy')).toBe(result.get('rudy burgers')));
  it('or are written the same, when the catalog has neither', () => {
    expect(result.get('cacho')).toBe(result.get('cacho burgers'));
    expect(result.get('cacho')?.name).toBe('Cacho Burgers');
  });
  it('a name found nowhere is the listed business written the same, not one that shares a word', () => {
    expect(result.get('rudy burgers.')).toBe(result.get('rudy'));
    expect(result.get('lo de rudy')).not.toBe(result.get('rudy'));
  });
  it('and what is not a place is nothing', () => expect(result.has('centro')).toBe(false));

  it('ignore the kind of place in the name, unless it is all there is', () => {
    expect(entityKey('Pizzería Rodelú')).toBe(entityKey('rodelu'));
    expect(entityKey('La Pizzería')).not.toBe('');
  });
});

it('asks for sweet and savoury namesakes apart', () => {
  expect(nameId({ name: 'García', food: 'parrilla' })).not.toBe(nameId({ name: 'garcia', food: 'helado' }));
  expect(nameId({ name: 'García', food: 'torta' })).toBe(nameId({ name: 'garcia', food: 'helado' }));
});

it('a tiny namesake of another town is not a branch', () => {
  const kept = withoutNamesakes([
    place('fogon', 'El Fogón', { ratingCount: 7000 }),
    place('tala', 'El Fogón', { city: 'Tala', ratingCount: 3 }),
    place('new', 'El Fogón', { ratingCount: 2 }),
    place('delivers', 'El Fogón', { city: 'Canelones', ratingCount: 88, vendorIds: ['c1'] }),
    place('known', 'El Fogón', { city: 'Punta del Este', ratingCount: 900 }),
  ]);
  expect(kept.map(({ id }) => id)).toEqual(['fogon', 'new', 'delivers', 'known']);
});
