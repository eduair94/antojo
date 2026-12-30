import { describe, expect, it } from 'vitest';
import { bestQuery, buildIndex } from '../scripts/taxonomy/build-index';
import type { DumpedProduct } from '../scripts/taxonomy/common';
import { photoId } from '@/lib/photo-insight';
import { askKey } from '@/lib/taxonomy/diet-asks';
import type { Classification } from '@/lib/taxonomy/schema';

const product = (vendorId: string, name: string, price: number, extra: Partial<DumpedProduct> = {}): DumpedProduct =>
  ({ vendorId, name, price, image: null, city: 'montevideo', section: null, description: null, ...extra }) as DumpedProduct;

describe('bestQuery', () => {
  it('uses the dish-name words most member names share', () => {
    const keys = new Map([
      ['pulpo a la gallega', 3],
      ['pulpo gallego con papas', 1],
    ]);
    expect(bestQuery('Pulpo a la gallega', keys)).toBe('pulpo gallega');
  });

  it('falls back to a word close to the dish name, never to a garnish', () => {
    expect(bestQuery('Pulpo a la parrilla', new Map([['pulpon con guarnicion', 2]]))).toBe('pulpon');
  });
});

describe('buildIndex', () => {
  const names: Record<string, Classification> = {
    'basterma casera': { dish: 'Basterma', category: 'carnes-y-parrilla', cuisine: 'armenia', rarity: 3 },
    basterma: { dish: 'Basterma', category: 'carnes-y-parrilla', cuisine: 'armenia', rarity: 3 },
    'agrega huevo frito': { dish: null, category: 'salsas-y-extras', cuisine: 'internacional', rarity: 0 },
    'coca cola': { dish: 'Coca-Cola', category: 'bebidas', cuisine: 'internacional', rarity: 0 },
  };
  const products = [
    product('v1', 'Basterma casera', 520, { image: 'https://img/1.jpg' }),
    product('v2', 'Basterma (100 g)', 480, { image: 'https://img/2.jpg', description: 'Apto celíacos' }),
    product('v2', 'Agrega huevo frito', 45),
    product('v3', 'Coca-Cola 600 ml', 120),
  ];

  it('groups products into dishes and drinks, and skips add-ons', () => {
    const dishes = buildIndex(products, names, { basterma: 'Carne curada armenia.' });
    expect(dishes.map((dish) => dish.slug)).toEqual(['basterma', 'coca-cola']);
    expect(dishes[0].drinkType).toBeUndefined();
    expect(dishes[1]).toMatchObject({ category: 'bebidas', drinkType: 'gaseosas', vendors: 1 });
    expect(dishes[0]).toMatchObject({ vendors: 2, min: 480, rarity: 3, cuisine: 'armenia', summary: 'Carne curada armenia.', photos: ['https://img/1.jpg', 'https://img/2.jpg'] });
  });

  it('counts the places that sell it on the app and says whether anybody delivers', () => {
    const [dish] = buildIndex([product('v1', 'Basterma', 520, { delivers: false }), product('carta:9', 'Basterma', 500, { ownMenu: true })], names, {});
    // One place is pickup only and nobody knows about the other.
    expect(dish).toMatchObject({ vendors: 2, appVendors: 1, delivers: null });
    expect(buildIndex([product('v1', 'Basterma', 520, { delivers: false })], names, {})[0].delivers).toBe(false);
    expect(buildIndex([product('v1', 'Basterma', 520, { delivers: false }), product('v2', 'Basterma', 500, { delivers: true })], names, {})[0].delivers).toBe(true);
  });

  it('applies hand overrides', () => {
    const [dish] = buildIndex(products, names, {}, { basterma: { rarity: 2, category: 'pollo' } });
    expect(dish).toMatchObject({ rarity: 2, category: 'pollo' });
  });

  it('takes the reviewed kind of drink over the word rules, and an override over both', () => {
    const verdict = { 'coca-cola': { category: 'bebidas' as const, cuisine: 'internacional' as const, rarity: 0 as const, drinkType: 'otras' as const } };
    expect(buildIndex(products, names, {}, {}, verdict).find((dish) => dish.slug === 'coca-cola')?.drinkType).toBe('otras');
    expect(buildIndex(products, names, {}, { 'coca-cola': { drinkType: 'gaseosas' } }, verdict).find((dish) => dish.slug === 'coca-cola')?.drinkType).toBe('gaseosas');
  });

  it('tells the diets half of the lines state from the ones worth asking about', () => {
    const plates = [product('v1', 'Basterma casera', 520, { description: 'Apto celíacos' }), product('v2', 'Basterma (100 g)', 480), product('v3', 'Basterma', 500)];
    const asks = { [askKey(plates[1])]: 'g', [askKey(plates[2])]: '' };
    expect(buildIndex(plates, names, {})[0]).not.toHaveProperty('ask');
    expect(buildIndex(plates, names, {}, {}, {}, {}, [], asks)[0]).toMatchObject({ diets: [], ask: ['sin-tacc'] });
    expect(buildIndex(plates.slice(0, 2), names, {}, {}, {}, {}, [], asks)[0]).toMatchObject({ diets: ['sin-tacc'] });
    // One guess in two lines is not enough to offer the dish.
    expect(buildIndex(plates.slice(1), names, {}, {}, {}, {}, [], asks)[0]).not.toHaveProperty('ask');
  });

  it('asks about a line by what its photo shows too', () => {
    const plate = product('v1', 'Basterma', 520, { image: 'https://img/basterma-1.jpg' });
    const photo = {
      kind: 'foto',
      matches: true,
      seen: 'basterma en hojaldre',
      appeal: 4,
      serving: 'plato',
      portion: 'individual',
      pieces: null,
      ingredients: ['hojaldre', 'carne'],
    } as const;
    const asks = { [askKey(plate)]: 'g' };
    expect(buildIndex([plate], names, {}, {}, {}, {}, [], asks)[0]).toMatchObject({ ask: ['sin-tacc'] });
    expect(buildIndex([plate], names, {}, {}, {}, {}, [], asks, { [photoId(plate.image!)!]: { ...photo, ingredients: [...photo.ingredients] } })[0]).not.toHaveProperty('ask');
  });

  it('lets an override fix the kind of drink', () => {
    const drink = buildIndex(products, names, {}, { 'coca-cola': { drinkType: 'otras' } }).find((dish) => dish.slug === 'coca-cola');
    expect(drink?.drinkType).toBe('otras');
  });
});
