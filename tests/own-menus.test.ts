import { describe, expect, it } from 'vitest';
import { buildIndex } from '../scripts/taxonomy/build-index';
import type { DumpedProduct } from '../scripts/taxonomy/common';
import { ownMenuProducts, repeatedProducts, unpricedProducts, type OwnMenuItem } from '../scripts/taxonomy/own-menus';
import { hasPage } from '@/lib/taxonomy/schema';

const item = (name: string, places: Partial<OwnMenuItem['places'][number]>[], product: Partial<OwnMenuItem['product']> = {}): OwnMenuItem => ({
  product: { id: name, name, description: null, section: null, price: 500, currency: 'UYU', image: null, ...product },
  places: places.map((place, index) => ({ id: String(index + 1), kind: 'restaurant', city: 'montevideo', vendorIds: [], closed: null, ...place })),
});
const app = (vendorId: string, name: string): DumpedProduct => ({ id: name, vendorId, city: 'montevideo', name, description: null, section: null, price: 450, image: null });

describe('own menus in the taxonomy', () => {
  it('adds every open place that shares the menu, off the app under its own id', () => {
    const rows = ownMenuProducts([item('Dorayaki', [{ id: '9' }, { id: '10', city: 'maldonado' }, { id: '11', closed: 'permanent' }])], []);
    expect(rows.map((row) => [row.vendorId, row.city, row.price, row.ownMenu])).toEqual([
      ['carta:9', 'montevideo', 500, true],
      ['carta:10', 'maldonado', 500, true],
    ]);
  });

  it('adds to a place on the app only what its app menu does not list', () => {
    const rows = ownMenuProducts([item('Bibimbap', [{ vendorIds: ['v1', 'v2'] }]), item('Ramén', [{ vendorIds: ['v1', 'v2'] }])], [app('v2', 'Ramen')]);
    expect(rows.map((row) => [row.name, row.vendorId])).toEqual([['Bibimbap', 'v1']]);
  });

  it('keeps apart what the app menu lists too, under the place whose menu it is', () => {
    const items = [
      item('Bibimbap', [{ vendorIds: ['v1'] }]),
      item('Ramén', [{ id: '9', vendorIds: ['v1', 'v2'] }, { id: '10' }, { id: '11', vendorIds: ['v2'], closed: 'permanent' }]),
    ];
    expect(repeatedProducts(items, [app('v2', 'Ramen')]).map((row) => [row.name, row.vendorId, row.place])).toEqual([['Ramén', 'v1', 'carta:9']]);
  });

  it('keeps a dollar price out of the peso numbers', () => {
    expect(ownMenuProducts([item('Pulpo', [{}], { price: 25, currency: 'USD' })], [])[0].price).toBeNull();
  });

  it('gives a rare dish only an own menu sells its page', () => {
    const products = ownMenuProducts([item('Shio pan', [{ id: '9' }])], []);
    const [dish] = buildIndex(products, { 'shio pan': { dish: 'Shio pan', category: 'panaderia', cuisine: 'japonesa', rarity: 3 } }, {});
    expect(dish).toMatchObject({ slug: 'shio-pan', vendors: 1, appVendors: 0, delivers: null, rarity: 3, min: 500 });
    expect(hasPage(dish)).toBe(true);
  });

  it('gives a rare dish nobody prices its page, with no price and once per place', () => {
    const places = [
      { id: '9', kind: 'restaurant' as const, city: 'montevideo', vendorIds: [], closed: null },
      { id: '10', kind: 'restaurant' as const, city: 'montevideo', vendorIds: ['v1'], closed: null },
    ];
    const boerek = { dish: { id: 'd1', name: 'Boerek de verdura', description: null, section: null }, places };
    const products = unpricedProducts([boerek], [app('v1', 'Boerek de verdura')]);
    expect(products.map((product) => [product.vendorId, product.price])).toEqual([['carta:9', null]]);
    const [dish] = buildIndex(products, { 'boerek de verdura': { dish: 'Börek de verdura', category: 'pastas', cuisine: 'medio-oriente', rarity: 3 } } as never, {});
    expect(dish).toMatchObject({ vendors: 0, unpriced: 1, products: 0, cities: [], min: null, median: null });
    expect(hasPage(dish)).toBe(true);
  });

  it('counts the bottles of a liquor store only when nobody else sells the drink', () => {
    const label = (dish: string) => ({ dish, category: 'bebidas-alcoholicas', cuisine: 'uruguaya', rarity: 1 });
    const names = { grappamiel: label('Grappamiel'), rakija: label('Rakija') } as never;
    const bottles = ownMenuProducts(
      [item('Grappamiel', [{ id: '9', kind: 'liquor_store' }], { price: 900 }), item('Rakija', [{ id: '9', kind: 'liquor_store' }], { price: 990 })],
      [],
    );
    const dishes = buildIndex([app('v1', 'Grappamiel'), ...bottles], names, {});
    const numbers = (slug: string) => dishes.find((dish) => dish.slug === slug);
    expect(numbers('grappamiel')).toMatchObject({ vendors: 1, products: 1, median: 450 });
    expect(numbers('rakija')).toMatchObject({ vendors: 1, products: 1, median: 990 });
  });

  it('never counts the places without a price among those that sell the dish', () => {
    const place = (id: string, vendorIds: string[] = []) => ({ id, kind: 'restaurant' as const, city: 'montevideo', vendorIds, closed: null });
    const sold = [app('v1', 'Ramen'), app('v2', 'Ramen')];
    const named = { dish: { id: 'd1', name: 'Ramen picante', description: null, section: null }, places: [place('9'), place('10', ['v2']), place('11')] };
    const label = { dish: 'Ramen', category: 'pastas', cuisine: 'japonesa', rarity: 1 } as const;
    const [dish] = buildIndex([...sold, ...unpricedProducts([named], sold)], { ramen: label, 'ramen picante': label } as never, {});
    expect(dish).toMatchObject({ vendors: 2, unpriced: 2, products: 2, median: 450 });
    expect(buildIndex(sold, { ramen: label } as never, {})[0]).not.toHaveProperty('unpriced');
  });
});
