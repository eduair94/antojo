import { describe, expect, it } from 'vitest';
import type { PlaceDishHit } from '@/lib/catalog';
import { pricedPlaces, sourceName, unpricedRows } from '@/lib/unpriced';

const hit = (id: string, name: string, vendorIds: string[] = []) => ({ dish: { id: `${id}-${name}`, name }, place: { id, vendorIds }, branches: 1 }) as unknown as PlaceDishHit;

describe('dishes without a price', () => {
  it('lists each place once, those already listed with a price left out', () => {
    const priced = pricedPlaces([{ vendorId: 'carta:1' }, { vendorId: 'v2' }]);
    const hits = [
      hit('1', 'Boerek'),
      hit('2', 'Boerek', ['v2', 'v9']),
      hit('3', 'Boerek de queso', ['v3']),
      hit('3', 'Boerek de carne', ['v3']),
      hit('4', 'Boerek'),
      { ...hit('5', 'x'), place: null },
    ];
    expect(unpricedRows(hits, priced, true).map((row) => [row.place.id, row.dish.name])).toEqual([
      ['3', 'Boerek de queso'],
      ['4', 'Boerek'],
    ]);
  });

  it('says nothing of places on the app when the priced list was cut', () => {
    expect(unpricedRows([hit('3', 'Boerek', ['v3']), hit('4', 'Boerek')], new Set(), false).map((row) => row.place.id)).toEqual(['4']);
  });

  it('names the source', () => {
    expect(sourceName({ readFrom: 'text', sourceUrl: 'https://www.instagram.com/p/x/' })).toBe('su Instagram');
    expect(sourceName({ readFrom: 'text', sourceUrl: 'https://a.uy/menu' })).toBe('su web');
    expect(sourceName({ readFrom: 'picture', sourceUrl: 'https://www.instagram.com/p/x/' })).toBe('una foto de su carta');
  });
});
