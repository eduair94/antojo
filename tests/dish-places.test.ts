import { describe, expect, it } from 'vitest';
import type { PlaceProductHit, PriceSummary } from '@/lib/catalog';
import { dishNumbers, indexNumbers, linesOffApp, listGap, missesPlaces } from '@/lib/dish-places';
import type { OfferRow } from '@/lib/offer-table';

const line = (id: string, vendorIds: string[]) => ({ product: { id, name: 'Dorayaki', price: 190 }, place: { id, vendorIds, kind: 'restaurant' } }) as unknown as PlaceProductHit;
const row = (vendorId: string, price: number, ownPrice: number | null = null) =>
  ({ vendorId, price, ownPrice, source: vendorId.startsWith('carta:') ? 'carta' : 'app' }) as OfferRow;
const summary = (vendors: number, min: number | null, median: number | null): PriceSummary => ({ vendors, products: vendors, min, max: min, avg: median, median });
const whole = (...numbers: Parameters<typeof summary>) => ({ complete: true, summary: summary(...numbers) });
const cheapEnd = (...numbers: Parameters<typeof summary>) => ({ complete: false, summary: summary(...numbers) });

describe('own-menu lines a dish adds', () => {
  const lines = [line('off', []), line('missing', ['v1', 'v2']), line('listed', ['v3', 'v4'])];

  it('keeps places off the app and places whose app menu lacks the dish', () => {
    expect(linesOffApp(lines, new Set(['v4']), true).map((hit) => hit.place!.id)).toEqual(['off', 'missing']);
  });

  it('keeps only places off the app when the app list was cut', () => {
    expect(linesOffApp(lines, new Set(['v4']), false).map((hit) => hit.place!.id)).toEqual(['off']);
  });
});

describe('lines of a liquor store', () => {
  const at = (id: string, kind: string) => ({ place: { id, kind, vendorIds: [] } }) as unknown as PlaceProductHit;
  const ids = (lines: PlaceProductHit[], sellers: string[] = []) => linesOffApp(lines, new Set(sellers), true).map((hit) => hit.place!.id);

  it('are listed only when nobody else sells it: a bottle is not the price of a glass', () => {
    expect(ids([at('shop', 'liquor_store')])).toEqual(['shop']);
    expect(ids([at('shop', 'liquor_store'), at('bar', 'bar')])).toEqual(['bar']);
    expect(ids([at('shop', 'liquor_store')], ['v1'])).toEqual([]);
  });
});

describe('numbers of a dish', () => {
  it('come from own menus when the app does not sell it', () => {
    expect(dishNumbers(whole(0, null, null), [row('carta:1', 280), row('carta:1', 900), row('carta:2', 320)])).toEqual({ places: 2, from: 280, median: 300 });
  });

  it('count each place once, at its lowest price', () => {
    expect(dishNumbers(whole(2, 400, 450), [row('a', 400, 350), row('b', 500), row('carta:1', 700)])).toEqual({ places: 3, from: 350, median: 500 });
  });

  it('keep the app median when the list does not hold every app place', () => {
    expect(dishNumbers(whole(300, 100, 420), [row('a', 100), row('carta:1', 90)])).toEqual({ places: 301, from: 90, median: 420 });
  });

  it('keep the app numbers when no own menu adds a place', () => {
    expect(dishNumbers(whole(2, 400, 450), [row('a', 400), row('b', 520)])).toEqual({ places: 2, from: 400, median: 450 });
  });

  it("are the index's when the list was cut at its cheap end, unless the list already holds more", () => {
    const cut = [row('a', 90), row('b', 120)];
    expect(dishNumbers(cheapEnd(2, 90, 105), cut, { vendors: 1500, median: 480 })).toEqual({ places: 1500, from: 90, median: 480 });
    expect(dishNumbers(cheapEnd(2, 90, 105), cut, { vendors: 1, median: 480 })).toEqual({ places: 2, from: 90, median: 480, atLeast: true });
  });

  it('count at least the places read, without a typical price, when only the cheap end of a city was read', () => {
    // Pizza in Montevideo, 2026-12-26: 258 places and $175 read, 563 and $275 in the catalog.
    expect(dishNumbers(cheapEnd(258, 70, 175), [row('a', 70), row('carta:1', 300)])).toEqual({ places: 259, from: 70, median: null, atLeast: true });
  });

  it('have no typical price when the read failed and only some rows are left', () => {
    expect(dishNumbers(null, [row('carta:1', 300), row('carta:2', 500)])).toEqual({ places: 2, from: 300, median: null, atLeast: true });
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

describe('what the table leaves out', () => {
  const rows = [row('a', 90), row('a', 95), row('b', 120)];
  const total = (places: number) => ({ places, from: 90, median: 480 });
  const cheapest = { cut: true, variants: false, sameSearch: true };

  it('is the dearer places, and the search has them', () => {
    expect(listGap(total(1309), rows, cheapest)).toBe('La lista trae 2 de los 1.309 lugares, empezando por los más baratos: hay más en el buscador.');
    expect(listGap({ places: 2, from: 90, median: null, atLeast: true }, rows, cheapest)).toBe(
      'La lista trae 2 lugares, empezando por los más baratos: puede haber más en el buscador.',
    );
  });

  it('is not in the search when the page links to other words', () => {
    // Pan dulce, 2026-12-26: "dulce" ran out of pages and the link looks for "panettone", which 4 places sell.
    expect(listGap(total(91), rows, { cut: true, variants: true, sameSearch: false })).toBe(
      'La lista trae 2 de los 91 lugares, empezando por los más baratos: el total cuenta también los que venden una variante.',
    );
    expect(listGap({ places: 2, from: 90, median: null, atLeast: true }, rows, { ...cheapest, sameSearch: false })).toBe('La lista trae 2 lugares, empezando por los más baratos.');
  });

  it('is only the variants when every line was read', () => {
    expect(listGap(total(91), rows, { cut: false, variants: true, sameSearch: true })).toBe(
      'La lista trae 2 de los 91 lugares: el total cuenta también los que venden una variante.',
    );
  });

  it('is not called dearer when nobody knows it was cut', () => {
    // Nuggets, 2026-12-26: 204 places in the catalog's statistics, 144 with a line that is the dish; none was left out for its price.
    expect(listGap(total(204), rows, { ...cheapest, cut: false })).toBe('La lista trae 2 de los 204 lugares: hay más en el buscador.');
  });

  it('is nothing when the table holds them all, or has no rows', () => {
    expect(listGap(total(2), rows, cheapest)).toBeNull();
    expect(listGap(total(30), [], cheapest)).toBeNull();
  });
});
