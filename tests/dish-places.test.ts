import { describe, expect, it } from 'vitest';
import type { PlaceProductHit, PriceSummary } from '@/lib/catalog';
import { dishNumbers, indexNumbers, linesOffApp, missesPlaces } from '@/lib/dish-places';
import type { OfferRow } from '@/lib/offer-table';

const line = (id: string, vendorIds: string[]) => ({ product: { id, name: 'Dorayaki', price: 190 }, place: { id, vendorIds } }) as unknown as PlaceProductHit;
const row = (vendorId: string, price: number, ownPrice: number | null = null) =>
  ({ vendorId, price, ownPrice, source: vendorId.startsWith('carta:') ? 'carta' : 'app' }) as OfferRow;
const summary = (vendors: number, min: number | null, median: number | null): PriceSummary => ({ vendors, products: vendors, min, max: min, avg: median, median });

describe('own-menu lines a dish adds', () => {
  const lines = [line('off', []), line('missing', ['v1', 'v2']), line('listed', ['v3', 'v4'])];

  it('keeps places off the app and places whose app menu lacks the dish', () => {
    expect(linesOffApp(lines, new Set(['v4']), true).map((hit) => hit.place!.id)).toEqual(['off', 'missing']);
  });

  it('keeps only places off the app when the app list was cut', () => {
    expect(linesOffApp(lines, new Set(['v4']), false).map((hit) => hit.place!.id)).toEqual(['off']);
  });
});

describe('numbers of a dish', () => {
  it('come from own menus when the app does not sell it', () => {
    expect(dishNumbers(summary(0, null, null), [row('carta:1', 280), row('carta:1', 900), row('carta:2', 320)])).toEqual({ places: 2, from: 280, median: 300 });
  });

  it('count each place once, at its lowest price', () => {
    expect(dishNumbers(summary(2, 400, 450), [row('a', 400, 350), row('b', 500), row('carta:1', 700)])).toEqual({ places: 3, from: 350, median: 500 });
  });

  it('keep the app median when the list does not hold every app place', () => {
    expect(dishNumbers(summary(300, 100, 420), [row('a', 100), row('carta:1', 90)])).toEqual({ places: 301, from: 90, median: 420 });
  });

  it('keep the app numbers when no own menu adds a place', () => {
    expect(dishNumbers(summary(2, 400, 450), [row('a', 400), row('b', 520)])).toEqual({ places: 2, from: 400, median: 450 });
  });

  it("are the index's when the list was cut at its cheap end, unless the list already holds more", () => {
    const cut = [row('a', 90), row('b', 120)];
    expect(dishNumbers(summary(2, 90, 105), cut, { vendors: 1500, median: 480 })).toEqual({ places: 1500, from: 90, median: 480 });
    expect(dishNumbers(summary(2, 90, 105), cut, { vendors: 1, median: 480 })).toEqual({ places: 2, from: 90, median: 105 });
  });

  it('are empty without rows', () => {
    expect(dishNumbers(null, [])).toEqual({ places: 0, from: null, median: null });
  });
});

describe('a read of the whole country against the index', () => {
  const read = (complete: boolean, vendors: number) => ({ complete, summary: { vendors } });
  const base = { variants: 9, appVendors: 100 };
  const alone = { variants: 0, appVendors: 100 };

  it('takes the index numbers for a cut read and for every base dish', () => {
    expect(indexNumbers(alone, read(false, 90))).toBe(alone);
    expect(indexNumbers(base, read(true, 78))).toBe(base);
    expect(indexNumbers(alone, read(true, 78))).toBeUndefined();
    expect(indexNumbers(base, null)).toBeUndefined();
  });

  it('gives no count per city when many places are missing', () => {
    expect(missesPlaces(base, read(true, 27))).toBe(true);
    expect(missesPlaces(base, read(true, 95))).toBe(false);
    expect(missesPlaces(alone, read(false, 95))).toBe(true);
  });
});
