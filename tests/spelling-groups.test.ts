import { describe, expect, it } from 'vitest';
import { ownMenuOrder } from '@/lib/line-order';
import { otherSpellings, sameButPlural } from '@/lib/spelling-groups';
import { findDishes, menuSpellings } from '@/lib/taxonomy';
import type { PlaceProductHit } from '@/lib/catalog';

describe('one dish, several spellings', () => {
  it('writes the search the other ways, keeping the rest of the words', () => {
    expect(otherSpellings('Börek')).toContain('burek');
    expect(otherSpellings('burek')).not.toContain('burek');
    expect(otherSpellings('burek de queso')).toContain('bureca de queso');
    expect(otherSpellings('cebiche')).toEqual(['ceviche', 'seviche']);
  });

  it('counts the singular of a plural as another spelling, not as another catalog search', () => {
    expect(otherSpellings('burecas')).toContain('bureca');
    expect(sameButPlural('burecas de queso', 'bureca de queso')).toBe(true);
    expect(menuSpellings('burecas')).not.toContain('bureca');
  });

  it('leaves alone what has one spelling, look-alikes included', () => {
    for (const q of ['milanesa', 'burger', 'burrito', '', 'hamburguesa con humo']) expect(otherSpellings(q), q).toEqual([]);
  });

  it('leaves out the spellings no menu uses', () => {
    expect(otherSpellings('cebiche mixto', (word) => word === 'ceviche')).toEqual(['ceviche mixto']);
  });

  it('finds the same dishes whatever way the word is typed, the ones called like the typed word first', () => {
    const names = (q: string) => findDishes({ q }, 400).map((dish) => dish.slug);
    for (const [one, other] of [
      ['burek', 'bureca'],
      ['humus', 'hummus'],
      ['kebap', 'kebab'],
    ]) {
      expect(new Set(names(one)), one).toEqual(new Set(names(other)));
      // Ranked by the typed word, then by its other spellings, then the rest: whatever dishes the weekly index has.
      const tier = (slug: string) => (slug.startsWith(one) ? 0 : otherSpellings(one).some((word) => slug.startsWith(word)) ? 1 : 2);
      const tiers = names(one).map(tier);
      expect(tiers, one).toEqual([...tiers].sort());
    }
  });
});

describe('ownMenuOrder', () => {
  const hit = (id: string, price: number, distanceMeters: number | null, currency = 'UYU') => ({ product: { id, price, currency }, place: { distanceMeters } }) as PlaceProductHit;
  const hits = [hit('far', 100, 900), hit('usd', 15, 50, 'USD'), hit('near', 300, 50), hit('unknown', 90, null)];
  const order = (sort: 'distance' | 'price_asc') => [...hits].sort(ownMenuOrder(sort)).map(({ product }) => product.id);

  it('sorts by price with dollars last, or by distance first', () => {
    expect(order('price_asc')).toEqual(['unknown', 'far', 'near', 'usd']);
    expect(order('distance')).toEqual(['near', 'usd', 'far', 'unknown']);
  });
});
