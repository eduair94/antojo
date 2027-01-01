import { describe, expect, it } from 'vitest';
import { menuKinds, menuNumbers, priceStanding, signatureDishes } from '@/lib/place-profile';
import type { DishEntry } from '@/lib/taxonomy/schema';

const line = (name: string, price: number | null, currency?: string) => ({ id: name, name, section: null, price, currency });
const entry = (slug: string, extra: Partial<DishEntry> = {}): DishEntry =>
  ({ slug, name: slug, category: 'postres', cuisine: 'japonesa', rarity: 0, vendors: 50, median: 300, ...extra }) as DishEntry;
const index: Record<string, DishEntry> = {
  Dorayaki: entry('dorayaki', { rarity: 2, vendors: 3 }),
  'Dorayaki matcha': entry('dorayaki', { rarity: 2, vendors: 3 }),
  'Shio pan': entry('shio-pan', { rarity: 3, vendors: 1, category: 'panaderia' }),
  Flan: entry('flan'),
  Kombucha: entry('kombucha', { category: 'bebidas', drinkType: 'jugos', rarity: 1 }),
};
const dishOf = ({ name }: { name: string }) => index[name];

describe('menu numbers', () => {
  it('leave add-ons and dollar prices out', () => {
    expect(menuNumbers([line('Pan', 10), line('Flan', 200), line('Dorayaki', 190), line('Pulpo', 25, 'USD'), line('Torta', 340)])).toEqual({
      items: 5,
      min: 190,
      median: 200,
      max: 340,
    });
  });

  it('are null for a menu with hardly any price', () => {
    expect(menuNumbers([line('Flan', 200), line('Agua', null)])).toBeNull();
  });
});

describe('what the menu has most of', () => {
  it('counts lines by kind and drops the kinds with one', () => {
    expect(menuKinds([line('Flan', 200), line('Dorayaki', 190), line('Shio pan', 280), line('Otra cosa', 100)], dishOf)).toEqual([
      { label: expect.any(String), href: '/categoria/postres', items: 2 },
    ]);
  });
});

describe('dishes few others sell', () => {
  it('come rarest first, each dish once, with its page', () => {
    const dishes = signatureDishes([line('Dorayaki', 190), line('Dorayaki matcha', 220), line('Flan', 200), line('Shio pan', 280)], dishOf);
    expect(dishes.map((dish) => [dish.name, dish.href, dish.places])).toEqual([
      ['Shio pan', '/plato/shio-pan', 1],
      ['Dorayaki', '/plato/dorayaki', 3],
    ]);
  });
});

describe('prices against the usual ones', () => {
  it('counts below, same and above, leaving other sizes and rare dishes out', () => {
    const flans = [200, 210, 220, 295, 305, 300, 400, 420].map((value) => line('Flan', value));
    expect(priceStanding([...flans, line('Flan', 60), line('Shio pan', 280)], dishOf)).toEqual({ compared: 8, below: 3, same: 3, above: 2 });
  });

  it('says nothing with few dishes in common', () => {
    expect(priceStanding([line('Flan', 200)], dishOf)).toBeNull();
  });
});
