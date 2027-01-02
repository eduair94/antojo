import { describe, expect, it } from 'vitest';
import { placePrices, type OfferRow } from '@/lib/offer-table';
import { filled, handlesOf, priceSpread, rangeOfHandles } from '@/lib/price-spread';

/** 21 places from $200 to $1200, every $50. */
const PRICES = Array.from({ length: 21 }, (_, index) => 200 + index * 50);
const spread = priceSpread(PRICES)!;

describe('priceSpread', () => {
  it('puts every place in one bar, between round numbers', () => {
    expect(spread).toMatchObject({ from: 200, to: 1200, step: 100 });
    expect(spread.bars).toHaveLength(10);
    expect(spread.bars.reduce((sum, bar) => sum + bar.places, 0)).toBe(PRICES.length);
    // The dearest is on the edge: it belongs to the last bar.
    expect(spread.bars.at(-1)).toEqual({ start: 1100, end: 1200, places: 3 });
  });

  it('says between which prices half of the places are, whatever the order they come in', () => {
    expect(priceSpread([...PRICES].reverse())).toEqual(spread);
    expect(spread).toMatchObject({ low: 450, high: 950 });
  });

  it('does not let one tray for twenty flatten the rest, and still counts it', () => {
    const tray = priceSpread([...PRICES, 9000])!;
    expect(tray.to).toBeLessThan(2000);
    expect(tray.bars.reduce((sum, bar) => sum + bar.places, 0)).toBe(22);
    expect(rangeOfHandles(tray, [tray.from, tray.to])).toEqual({});
  });

  it('draws nothing for a few places, nor when all charge about the same', () => {
    expect(priceSpread(PRICES.slice(0, 11))).toBeNull();
    expect(priceSpread(Array.from({ length: 40 }, () => 350))).toBeNull();
  });

  it('never draws more bars than a phone can show', () => {
    for (const scale of [0.1, 0.37, 1, 3.3, 20]) expect(priceSpread(PRICES.map((price) => price * scale))!.bars.length).toBeLessThanOrEqual(18);
  });
});

describe('the handles', () => {
  it('filter nothing at the two ends', () => {
    expect(handlesOf(spread, {})).toEqual([200, 1200]);
    expect(rangeOfHandles(spread, [200, 1200])).toEqual({ min: undefined, max: undefined });
  });

  it('go to a range typed or shared, and back to the same range', () => {
    expect(handlesOf(spread, { min: 300, max: 700 })).toEqual([300, 700]);
    expect(rangeOfHandles(spread, [300, 700])).toEqual({ min: 300, max: 700 });
  });

  it('stay inside the bars and apart with a range that is not on them', () => {
    expect(handlesOf(spread, { min: 5000 })).toEqual([1100, 1200]);
    expect(handlesOf(spread, { max: 50 })).toEqual([200, 300]);
  });
});

describe('a range', () => {
  it('fills the part of a bar it covers', () => {
    const bar = { start: 400, end: 500, places: 1 };
    expect(filled(bar, 450, 950)).toEqual({ left: 50, width: 50 });
    expect(filled(bar, 200, 1200)).toEqual({ left: 0, width: 100 });
    expect(filled(bar, 600, 700).width).toBe(0);
  });
});

describe('placePrices', () => {
  it("takes each place once, at its lowest line and the lower of the app's price and its own", () => {
    const rows = [
      { vendorId: 'a', price: 500 },
      { vendorId: 'a', price: 400 },
      { vendorId: 'b', price: 600, ownPrice: 520 },
    ] as unknown as OfferRow[];
    expect(placePrices(rows)).toEqual([400, 520]);
  });
});
