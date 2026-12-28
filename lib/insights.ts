/**
 * Aggregates behind /analiticas: medians, spreads, weighted medians, price
 * indexes and change summaries. Pure (no catalog calls), tested in
 * tests/insights.test.ts. lib/market.ts feeds them catalog and taxonomy data.
 */
import { makersOf } from './taxonomy/schema';
import type { PriceChange } from './catalog';

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  return quantile(
    [...values].sort((a, b) => a - b),
    0.5,
  );
}

/** Value at `q` (0-1) of ascending `sorted` values, interpolating between neighbours. */
export function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) throw new Error('quantile of an empty list');
  const position = (sorted.length - 1) * Math.min(1, Math.max(0, q));
  const below = Math.floor(position);
  const above = Math.ceil(position);
  return sorted[below] + (sorted[above] - sorted[below]) * (position - below);
}

export interface Spread {
  n: number;
  p10: number;
  p25: number;
  median: number;
  p75: number;
  p90: number;
}

/** Where most prices fall: the middle half (p25-p75), most of them (p10-p90) and the median. */
export function spread(values: number[]): Spread | null {
  const sorted = values.filter((value) => Number.isFinite(value) && value > 0).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  return {
    n: sorted.length,
    p10: quantile(sorted, 0.1),
    p25: quantile(sorted, 0.25),
    median: quantile(sorted, 0.5),
    p75: quantile(sorted, 0.75),
    p90: quantile(sorted, 0.9),
  };
}

/** The value where half of the total weight lies below: each item counts `weight` times. */
export function weightedMedian(items: { value: number; weight: number }[]): number | null {
  const usable = items.filter((item) => Number.isFinite(item.value) && item.weight > 0).sort((a, b) => a.value - b.value);
  const total = usable.reduce((sum, item) => sum + item.weight, 0);
  if (total === 0) return null;
  let running = 0;
  for (const item of usable) {
    running += item.weight;
    if (running >= total / 2) return item.value;
  }
  return usable[usable.length - 1].value;
}

/** One dish of the taxonomy index, as the mix needs it. */
export interface MixEntry {
  vendors: number;
  unpriced?: number;
  median: number | null;
}

export interface MixRow<K extends string> {
  key: K;
  /** Distinct dishes in the group. */
  dishes: number;
  /** Dish-place pairs: a place selling three pizzas counts three times. */
  offers: number;
  /** Typical price: the dishes' medians, each weighted by the places that sell it. */
  median: number | null;
  /** Dishes only one place sells. */
  single: number;
}

/** Groups taxonomy dishes (by category, cuisine or kind of drink) into supply and price numbers, most offers first. */
export function menuMix<T extends MixEntry, K extends string>(entries: T[], keyOf: (entry: T) => K | null | undefined): MixRow<K>[] {
  const groups = new Map<K, T[]>();
  for (const entry of entries) {
    const key = keyOf(entry);
    if (key == null) continue;
    const list = groups.get(key) ?? [];
    list.push(entry);
    groups.set(key, list);
  }
  return [...groups.entries()]
    .map(([key, list]) => ({
      key,
      dishes: list.length,
      offers: list.reduce((sum, entry) => sum + entry.vendors, 0),
      median: weightedMedian(list.filter((entry) => entry.median != null).map((entry) => ({ value: entry.median!, weight: entry.vendors }))),
      single: list.filter((entry) => makersOf(entry) <= 1).length,
    }))
    .sort((a, b) => b.offers - a.offers);
}

export interface Point {
  lat: number;
  lng: number;
}

/** Kilometres between two points, flat-earth approximation (good to a few metres inside a city). */
export function distanceKm(a: Point, b: Point): number {
  const kmPerDegree = 111.32;
  const dx = (a.lng - b.lng) * kmPerDegree * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180);
  const dy = (a.lat - b.lat) * kmPerDegree;
  return Math.hypot(dx, dy);
}

/** The zone whose centre is closest to the point, if one is within `maxKm`. */
export function nearestZone<Z extends Point>(point: Point, zones: Z[], maxKm: number): Z | undefined {
  let best: Z | undefined;
  let bestKm = Infinity;
  for (const zone of zones) {
    const km = distanceKm(point, zone);
    if (km < bestKm) {
      best = zone;
      bestKm = km;
    }
  }
  return bestKm <= maxKm ? best : undefined;
}

/** One price of one place, compared with the citywide median of the same dish. */
export interface ZoneObservation {
  zone: string;
  place: string;
  /** price / citywide median of the dish. */
  ratio: number;
}

export interface ZoneIndex {
  zone: string;
  /** 100 = the citywide median; 120 = a typical price 20 % above it. */
  index: number;
  observations: number;
  places: number;
}

/**
 * Price index per zone: the median of its places' price ratios, times 100.
 * Zones with fewer than `minObservations` prices or `minPlaces` places are
 * left out. Cheapest first.
 */
export function zoneIndexes(observations: ZoneObservation[], minObservations: number, minPlaces = 1): ZoneIndex[] {
  const byZone = new Map<string, ZoneObservation[]>();
  for (const observation of observations) {
    const list = byZone.get(observation.zone) ?? [];
    list.push(observation);
    byZone.set(observation.zone, list);
  }
  return [...byZone.entries()]
    .map(([zone, list]) => ({
      zone,
      index: Math.round(median(list.map((item) => item.ratio))! * 100),
      observations: list.length,
      places: new Set(list.map((item) => item.place)).size,
    }))
    .filter((row) => row.observations >= minObservations && row.places >= minPlaces)
    .sort((a, b) => a.index - b.index || b.observations - a.observations);
}

export interface ChangeGroup<K extends string> {
  key: K;
  /** Median change in percent. */
  median: number;
  products: number;
  places: number;
}

export interface ChangeSummary<K extends string> {
  /** Median of each place's median change: every place counts once, however long its menu. */
  placeMedian: number | null;
  products: number;
  places: number;
  /** Share of products that went up, 0-100. */
  upShare: number | null;
  /** Dates of the readings compared: the earlier ones and the new ones. */
  previousFrom: string | null;
  previousTo: string | null;
  from: string | null;
  to: string | null;
  groups: ChangeGroup<K>[];
}

function oldestAndNewest(dates: string[]): [string | null, string | null] {
  if (dates.length === 0) return [null, null];
  const sorted = [...dates].sort();
  return [sorted[0], sorted[sorted.length - 1]];
}

/**
 * Summary of comparable price changes (already filtered, see comparableChanges
 * in lib/data.ts), overall and per group. Groups need `minProducts` products
 * from at least `minPlaces` places; biggest rise first.
 */
export function summarizeChanges<K extends string>(
  changes: PriceChange[],
  groupOf: (change: PriceChange) => K | null | undefined,
  { minProducts = 10, minPlaces = 3 }: { minProducts?: number; minPlaces?: number } = {},
): ChangeSummary<K> {
  const rows = changes.filter((change) => change.changePct != null);
  const byPlace = new Map<string, number[]>();
  const byGroup = new Map<K, PriceChange[]>();
  for (const change of rows) {
    byPlace.set(change.vendor.id, [...(byPlace.get(change.vendor.id) ?? []), change.changePct!]);
    const key = groupOf(change);
    if (key != null) byGroup.set(key, [...(byGroup.get(key) ?? []), change]);
  }
  const placeMedians = [...byPlace.values()].map((values) => median(values)!);
  const [previousFrom, previousTo] = oldestAndNewest(rows.map((change) => change.previousObservedAt).filter((at): at is string => at != null));
  const [from, to] = oldestAndNewest(rows.map((change) => change.at));
  const groups = [...byGroup.entries()]
    .map(([key, list]) => ({
      key,
      median: median(list.map((change) => change.changePct!))!,
      products: list.length,
      places: new Set(list.map((change) => change.vendor.id)).size,
    }))
    .filter((group) => group.products >= minProducts && group.places >= minPlaces)
    .sort((a, b) => b.median - a.median);
  return {
    placeMedian: median(placeMedians),
    products: rows.length,
    places: byPlace.size,
    upShare: rows.length ? (rows.filter((change) => change.changePct! > 0).length / rows.length) * 100 : null,
    previousFrom,
    previousTo,
    from,
    to,
    groups,
  };
}

export type HeatLevel = 0 | 1 | 2 | 3 | 4;

/** Shade step of a value for a heat table: 0 for none, 1 for any, then 2-4 from each threshold up. */
export function heatLevel(value: number, thresholds: readonly [number, number, number]): HeatLevel {
  if (!(value > 0)) return 0;
  if (value >= thresholds[2]) return 4;
  if (value >= thresholds[1]) return 3;
  return value >= thresholds[0] ? 2 : 1;
}

/** Round number at or above `value` for an axis end: 1, 2, 2.5 or 5 times a power of ten. */
export function niceCeil(value: number): number {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 2, 2.5, 5, 10]) if (step * power >= value) return step * power;
  return 10 * power;
}

/** Evenly spaced axis ticks from 0 to `max`, with `count` intervals. */
export function ticks(max: number, count = 4): number[] {
  return Array.from({ length: count + 1 }, (_, index) => (max / count) * index);
}
