import { describe, expect, it } from 'vitest';
import { shortName } from '../lib/business-name';
import type { CatalogPlace } from '../scripts/tops/common';
import { isSpecialist, unnamedSpecialists } from '../scripts/tops/specialists';

const place = (id: string, name: string, extra: Partial<CatalogPlace> = {}): CatalogPlace => ({
  id,
  name,
  kind: 'cafe',
  city: 'Montevideo',
  street: null,
  rating: 4.7,
  ratingCount: 300,
  vendorIds: [],
  closed: null,
  menuItems: 0,
  menuSearch: null,
  instagram: null,
  logo: null,
  lat: -34.9,
  lng: -56.16,
  ...extra,
});
const names = (places: CatalogPlace[], named: Parameters<typeof unnamedSpecialists>[1] = []) => unnamedSpecialists({ places, vendors: [] }, named)('cafe').map(({ name }) => name);

describe('places about one food', () => {
  it('are known by their kind, or by their name when the food has none', () => {
    expect(isSpecialist('cafe', place('1', 'Estudio-Café'))).toBe(true);
    expect(isSpecialist('cafe', place('1', 'Bar Facal', { kind: 'bar' }))).toBe(false);
    expect(isSpecialist('chivito', place('1', 'Chivitería Marcos', { kind: 'fast_food' }))).toBe(true);
    expect(isSpecialist('torta', place('1', 'Tortas fritas La Rambla', { kind: 'fast_food' }))).toBe(false);
  });

  it('lose what is not their name', () => {
    expect(shortName('Lu-Café | Pocitos')).toBe('Lu-Café');
    expect(shortName('Espacio Bilu ,Craft Beer')).toBe('Espacio Bilu');
    expect(shortName('Estudio-Café')).toBe('Estudio-Café');
    expect(shortName('𝙿𝙸𝚉𝚉𝙴𝚁Í𝙰 POPULAR')).toBe('Pizzería Popular');
    expect(shortName('FOK')).toBe('FOK');
  });

  it('enter although nobody names them, unless they are closed', () => {
    expect(names([place('1', 'Estudio-Café'), place('2', 'Cerrado Café', { closed: 'permanent' }), place('3', 'Un Bar', { kind: 'bar' })])).toEqual(['Estudio-Café']);
  });

  it('are not one business for sharing a name that says nothing, or one of another town', () => {
    const salto = { city: 'Salto', ratingCount: 100 };
    expect(names([place('1', 'Café Bar'), place('2', 'Café Bar', salto)])).toEqual([]);
    expect(unnamedSpecialists({ places: [place('1', 'El Fogón'), place('2', 'El Fogón', salto)], vendors: [] }, [])('cafe')[0].placeIds).toEqual(['1']);
    expect(names([place('1', 'La Barra'), place('2', 'La Barra Dulce')])).toEqual(['La Barra', 'La Barra Dulce']);
  });

  it('are one business with their branches, and none when people name it already', () => {
    const places = [place('1', 'Saint Germain'), place('2', 'Saint Germain Alianza Francesa'), place('3', 'Otro Lugar')];
    expect(unnamedSpecialists({ places, vendors: [] }, [])('cafe').find(({ name }) => name === 'Saint Germain')?.placeIds).toEqual(['1', '2']);
    expect(names(places, [{ id: 'x', name: 'Saint Germain', kind: 'local', placeIds: ['1'], vendorIds: [] }])).toEqual(['Otro Lugar']);
  });
});
