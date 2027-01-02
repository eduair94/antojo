import { describe, expect, it } from 'vitest';
import type { Product, ProductHit, Vendor } from '@/lib/catalog';
import { addLines, kindSample, lineOrder, mergeLines } from '@/lib/line-order';

const vendor = (id: string, distanceMeters: number | null = 500): Vendor => ({
  id,
  name: `Local ${id}`,
  city: 'montevideo',
  url: null,
  address: null,
  lat: -34.9,
  lng: -56.16,
  distanceMeters,
  rating: null,
  ratingCount: null,
  deliveryMethods: [],
  logo: null,
  menuObservedAt: null,
  menuProducts: 10,
});

const line = (vendorId: string, productId: string, product: Partial<Product> = {}, distanceMeters?: number | null): ProductHit => ({
  vendor: vendor(vendorId, distanceMeters),
  product: {
    id: productId,
    name: `Plato ${productId}`,
    description: null,
    section: null,
    price: 100,
    originalPrice: null,
    discountPct: null,
    currency: 'UYU',
    available: true,
    hasOptions: false,
    mostOrdered: false,
    image: null,
    observedAt: '2026-12-19T00:00:00Z',
    ...product,
  },
});

const ids = (hits: ProductHit[]) => hits.map((hit) => hit.product.id);

describe('lineOrder', () => {
  it('orders like the catalog for every sort', () => {
    const cheap = line('a', 'cheap', { price: 100, unitPrice: 50, discountPct: 10, observedAt: '2026-12-01T00:00:00Z' }, 900);
    const dear = line('b', 'dear', { price: 300, unitPrice: 25, discountPct: 40, observedAt: '2026-12-20T00:00:00Z' }, 100);
    const sorted = (sort: Parameters<typeof lineOrder>[0]) => ids([cheap, dear].sort(lineOrder(sort)));
    expect(sorted('price_asc')).toEqual(['cheap', 'dear']);
    expect(sorted('price_desc')).toEqual(['dear', 'cheap']);
    expect(sorted('unit_price_asc')).toEqual(['dear', 'cheap']);
    expect(sorted('unit_price_desc')).toEqual(['cheap', 'dear']);
    expect(sorted('distance')).toEqual(['dear', 'cheap']);
    expect(sorted('discount')).toEqual(['dear', 'cheap']);
    expect(sorted('newest')).toEqual(['dear', 'cheap']);
  });

  it('puts lines missing the value last', () => {
    const near = line('a', 'near', {}, 100);
    const unknown = line('b', 'unknown', {}, null);
    expect(ids([unknown, near].sort(lineOrder('distance')))).toEqual(['near', 'unknown']);
    const priced = line('a', 'priced', { price: 100 });
    const unpriced = line('b', 'unpriced', { price: null });
    expect(ids([unpriced, priced].sort(lineOrder('price_desc')))).toEqual(['priced', 'unpriced']);
  });
});

describe('mergeLines', () => {
  it('joins several searches without repeats, in order, two per place at most', () => {
    const pizzas = [line('a', 'p1', { price: 300 }), line('a', 'p2', { price: 200 }), line('b', 'p3', { price: 250 })];
    const beers = [line('a', 'c1', { price: 150 }), line('c', 'c2', { price: 120 }), line('b', 'p3', { price: 250 })];
    expect(ids(mergeLines([pizzas, beers], 'price_asc', 2))).toEqual(['c2', 'c1', 'p2', 'p3']);
  });

  it('gives nothing for no searches', () => {
    expect(mergeLines([], 'newest', 2)).toEqual([]);
    expect(mergeLines([[], []], 'newest', 2)).toEqual([]);
  });
});

describe('addLines', () => {
  it('puts the extra lines in order without taking the room of those already there', () => {
    const lines = [line('a', '1', { price: 100 }), line('a', '2', { price: 200 }), line('b', '3', { price: 300 })];
    const extra = [line('a', '4', { price: 400 }), line('b', '5', { price: 600 }), line('b', '6', { price: 500 }), line('c', '7', { price: 700 })];
    const ids = (sort: 'price_asc' | 'price_desc') => addLines(lines, extra, sort, 2).map(({ product }) => product.id);
    // a is full; b has room for one, the cheapest of its two.
    expect(ids('price_asc')).toEqual(['1', '2', '3', '6', '7']);
    expect(ids('price_desc')).toEqual(['7', '6', '3', '2', '1']);
  });
});

describe('kindSample', () => {
  const dish = (name: string, category: string, drinkType: string | null = null) => ({ name, category, drinkType });
  const dishes = [
    dish('muzzarella', 'pizzas'),
    dish('fugazzeta', 'pizzas'),
    dish('napolitana', 'pizzas'),
    dish('rubia', 'bebidas', 'cervezas'),
    dish('negra', 'bebidas', 'cervezas'),
    dish('tannat', 'bebidas', 'vinos'),
  ];
  const names = (list: { name: string }[]) => list.map((entry) => entry.name);

  it('takes from each chosen type in turns, so one type does not fill the sample', () => {
    expect(names(kindSample(dishes, ['pizzas', 'cervezas', 'vinos'], 4))).toEqual(['muzzarella', 'fugazzeta', 'rubia', 'tannat']);
  });

  it('fills with what a type has left when another runs out', () => {
    expect(names(kindSample(dishes, ['vinos', 'pizzas'], 3))).toEqual(['muzzarella', 'fugazzeta', 'tannat']);
  });

  it('takes the first ones when no type was chosen', () => {
    expect(names(kindSample(dishes, [], 2))).toEqual(['muzzarella', 'fugazzeta']);
  });

  it('gives what there is when asked for more', () => {
    expect(kindSample(dishes, ['cervezas'], 8)).toHaveLength(2);
    expect(kindSample([], ['pizzas'], 8)).toEqual([]);
  });
});
