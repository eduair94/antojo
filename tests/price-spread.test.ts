import { describe, expect, it } from 'vitest';
import { placePrices, type OfferRow } from '@/lib/offer-table';
import { filled, handlesOf, middleOf, priceSpread, rangeAfter, rangeOfHandles } from '@/lib/price-spread';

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

  it.each([
    ['one tray among 13 places', [300, 340, 380, 420, 450, 480, 500, 520, 560, 600, 650, 700, 3500]],
    ['two trays among 27', [...Array.from({ length: 25 }, (_, index) => 300 + index * 16), 4000, 4200]],
  ])('does not let %s flatten the rest', (_, prices) => {
    const tray = priceSpread(prices)!;
    expect(tray.to).toBeLessThanOrEqual(750);
    expect(tray.bars.filter((bar) => bar.places > 0).length).toBeGreaterThanOrEqual(8);
    expect(tray.bars.reduce((sum, bar) => sum + bar.places, 0)).toBe(prices.length);
  });

  it('draws a second group of prices where it is, not in the last usual bar', () => {
    const units = Array.from({ length: 20 }, (_, index) => 80 + index * 2.5);
    const dozens = [880, 900, 920, 950, 990];
    const both = priceSpread([...units, ...dozens])!;
    expect(both.to).toBeGreaterThanOrEqual(990);
    expect(both.bars.filter((bar) => bar.start >= 800).reduce((sum, bar) => sum + bar.places, 0)).toBe(dozens.length);
  });

  it('marks the bar of a price that half of the places share', () => {
    const brand = priceSpread([60, 75, 90, ...Array.from({ length: 14 }, () => 120), 150, 180, 210])!;
    expect(brand.low).toBe(brand.high);
    const [low, high] = middleOf(brand);
    expect(low).toBeLessThanOrEqual(120);
    expect(high).toBeGreaterThan(120);
    expect(middleOf(spread)).toEqual([450, 950]);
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

  it('leave the end that did not move as it was typed', () => {
    const typed = { min: 620, max: 640 };
    const [low, high] = handlesOf(spread, typed);
    expect(rangeAfter(spread, typed, [low, high])).toEqual(typed);
    expect(rangeAfter(spread, typed, [500, high])).toEqual({ min: 500, max: 640 });
    expect(rangeAfter(spread, { max: 5000 }, [300, 1200])).toEqual({ min: 300, max: 5000 });
    // The low handle went over what was typed as the top: both ends follow the handles.
    expect(rangeAfter(spread, { min: 300, max: 640 }, [600, 700])).toEqual({ min: 600, max: 700 });
    expect(rangeAfter(spread, { min: 300, max: 610 }, [650, 710])).toEqual({ min: 650, max: 710 });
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
