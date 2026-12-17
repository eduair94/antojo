import { describe, expect, it } from 'vitest';
import type { PriceChange } from '@/lib/catalog';
import { monthYear } from '@/lib/format';
import { distanceKm, heatLevel, median, menuMix, nearestZone, niceCeil, quantile, spread, summarizeChanges, ticks, weightedMedian, zoneIndexes } from '@/lib/insights';

describe('median and quantile', () => {
  it('takes the middle value, or the mean of the two middle ones', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
  });

  it('interpolates between neighbours', () => {
    expect(quantile([10, 20, 30, 40, 50], 0.25)).toBe(20);
    expect(quantile([10, 20], 0.5)).toBe(15);
    expect(quantile([10, 20], 2)).toBe(20);
    expect(() => quantile([], 0.5)).toThrow();
  });
});

describe('spread', () => {
  it('ignores zero and missing prices and reports the sample size', () => {
    const result = spread([0, Number.NaN, 100, 200, 300, 400, 500]);
    expect(result).toEqual({ n: 5, p10: 140, p25: 200, median: 300, p75: 400, p90: 460 });
  });

  it('is null with no prices', () => {
    expect(spread([0, -5])).toBeNull();
  });
});

describe('weightedMedian', () => {
  it('lets heavier values pull the middle', () => {
    expect(
      weightedMedian([
        { value: 100, weight: 1 },
        { value: 500, weight: 10 },
        { value: 900, weight: 1 },
      ]),
    ).toBe(500);
    expect(
      weightedMedian([
        { value: 100, weight: 10 },
        { value: 500, weight: 1 },
      ]),
    ).toBe(100);
  });

  it('skips items without weight and is null when nothing weighs', () => {
    expect(weightedMedian([{ value: 1, weight: 0 }])).toBeNull();
    expect(
      weightedMedian([
        { value: 1, weight: 0 },
        { value: 7, weight: 2 },
      ]),
    ).toBe(7);
  });
});

describe('menuMix', () => {
  const entries = [
    { kind: 'pizza', vendors: 10, median: 300 },
    { kind: 'pizza', vendors: 1, median: 900 },
    { kind: 'sushi', vendors: 2, median: 500 },
    { kind: 'sushi', vendors: 1, median: null },
    { kind: null, vendors: 50, median: 100 },
  ];

  it('counts dishes, offers and single-place dishes, most offers first', () => {
    expect(menuMix(entries, (entry) => entry.kind)).toEqual([
      { key: 'pizza', dishes: 2, offers: 11, median: 300, single: 1 },
      { key: 'sushi', dishes: 2, offers: 3, median: 500, single: 1 },
    ]);
  });
});

describe('nearestZone', () => {
  const zones = [
    { id: 'pocitos', lat: -34.9105, lng: -56.1518 },
    { id: 'centro', lat: -34.9056, lng: -56.1913 },
  ];

  it('measures city distances in km', () => {
    expect(distanceKm(zones[0], zones[1])).toBeGreaterThan(3.5);
    expect(distanceKm(zones[0], zones[1])).toBeLessThan(3.8);
  });

  it('picks the closest centre within reach', () => {
    expect(nearestZone({ lat: -34.909, lng: -56.155 }, zones, 2.5)?.id).toBe('pocitos');
    expect(nearestZone({ lat: -34.8, lng: -56.0 }, zones, 2.5)).toBeUndefined();
  });
});

describe('zoneIndexes', () => {
  const observations = [
    { zone: 'a', place: '1', ratio: 1.2 },
    { zone: 'a', place: '2', ratio: 1.4 },
    { zone: 'a', place: '2', ratio: 1.3 },
    { zone: 'b', place: '3', ratio: 0.8 },
    { zone: 'b', place: '4', ratio: 0.9 },
    { zone: 'c', place: '5', ratio: 1 },
  ];

  it('gives each zone the median ratio as an index of 100, cheapest first', () => {
    expect(zoneIndexes(observations, 2)).toEqual([
      { zone: 'b', index: 85, observations: 2, places: 2 },
      { zone: 'a', index: 130, observations: 3, places: 2 },
    ]);
  });

  it('drops zones with too few places', () => {
    expect(zoneIndexes(observations, 2, 3)).toEqual([]);
  });
});

describe('summarizeChanges', () => {
  const change = (vendor: string, name: string, changePct: number, previous = '2022-07-09T07:00:00Z', at = '2026-12-16T12:00:00Z'): PriceChange => ({
    kind: 'price',
    at,
    previousObservedAt: previous,
    product: { id: `${vendor}-${name}`, name },
    price: 100 + changePct,
    previousPrice: 100,
    changePct,
    vendor: { id: vendor, name: vendor, city: 'montevideo' },
  });
  const changes = [
    change('a', 'pizza', 10),
    change('a', 'pizza 2', 20),
    change('a', 'pizza 3', 30),
    change('b', 'pizza', 40, '2022-08-01T00:00:00Z'),
    change('c', 'flan', -10, '2022-07-01T00:00:00Z', '2026-12-17T12:00:00Z'),
  ];
  const groupOf = (item: PriceChange) => (item.product.name.startsWith('pizza') ? 'pizzas' : 'postres');

  it('counts every place once in the typical change', () => {
    const summary = summarizeChanges(changes, groupOf, { minProducts: 1, minPlaces: 1 });
    // Place medians: a 20, b 40, c -10.
    expect(summary.placeMedian).toBe(20);
    expect(summary.products).toBe(5);
    expect(summary.places).toBe(3);
    expect(summary.upShare).toBe(80);
  });

  it('reports the dates of both readings', () => {
    const summary = summarizeChanges(changes, groupOf);
    expect(summary.previousFrom).toBe('2022-07-01T00:00:00Z');
    expect(summary.previousTo).toBe('2022-08-01T00:00:00Z');
    expect(summary.from).toBe('2026-12-16T12:00:00Z');
    expect(summary.to).toBe('2026-12-17T12:00:00Z');
  });

  it('keeps groups with enough products and places, biggest rise first', () => {
    expect(summarizeChanges(changes, groupOf, { minProducts: 1, minPlaces: 1 }).groups.map((group) => [group.key, group.median])).toEqual([
      ['pizzas', 25],
      ['postres', -10],
    ]);
    expect(summarizeChanges(changes, groupOf, { minProducts: 4, minPlaces: 2 }).groups.map((group) => group.key)).toEqual(['pizzas']);
    expect(summarizeChanges(changes, groupOf).groups).toEqual([]);
  });

  it('is empty without changes', () => {
    expect(summarizeChanges([], groupOf)).toMatchObject({ placeMedian: null, products: 0, places: 0, upShare: null, groups: [] });
  });
});

describe('chart helpers', () => {
  it('shades by thresholds, with any value above zero visible', () => {
    expect([0, 1, 3, 6, 10, 50].map((value) => heatLevel(value, [3, 6, 10]))).toEqual([0, 1, 2, 3, 4, 4]);
  });

  it('rounds an axis end up to a clean number', () => {
    expect(niceCeil(1340)).toBe(2000);
    expect(niceCeil(880)).toBe(1000);
    expect(niceCeil(230)).toBe(250);
    expect(niceCeil(0)).toBe(1);
    expect(ticks(1000)).toEqual([0, 250, 500, 750, 1000]);
  });

  it('writes month and year', () => {
    expect(monthYear('2022-07-09T07:42:26Z')).toMatch(/^jul\S* (de )?2022$/);
    expect(monthYear(null)).toBe('sin fecha');
  });
});
