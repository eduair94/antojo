import { quantile } from './insights';

/**
 * How a dish's prices are spread among the places that sell it, for the bars
 * that show them and filter by them (components/dish/price-chart.tsx). One
 * price per place, its lowest. Pure: no data access.
 */

/** Fewer places than this are read faster in the list than in bars. */
export const MIN_SPREAD_PLACES = 12;
/** More bars than this are too thin to read on a phone. */
const MOST_BARS = 18;
const FEWEST_BARS = 5;
/** The bars may leave at most one place in ten above them, counted in the last bar. */
const USUAL_SHARE = 0.9;
/** Widths a bar can have, in pesos: round numbers, because both ends of the range snap to them. */
const STEPS = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000];

export interface PriceBar {
  start: number;
  /** Not part of the bar, except in the last one, which also holds everything dearer. */
  end: number;
  places: number;
}

export interface PriceSpread {
  /** One per place, ascending. */
  prices: number[];
  /** The ends of the bars, both multiples of `step`. */
  from: number;
  to: number;
  step: number;
  bars: PriceBar[];
  /** Half of the places charge between these two. */
  low: number;
  high: number;
}

/** A price range as the list filters by it: an end that is not set does not cut. */
export interface PriceRange {
  min?: number;
  max?: number;
}

/** Null when bars would say nothing: few places, or all of them at about the same price. */
export function priceSpread(prices: readonly number[]): PriceSpread | null {
  if (prices.length < MIN_SPREAD_PLACES) return null;
  const sorted = [...prices].sort((a, b) => a - b);
  const min = sorted[0];
  const low = quantile(sorted, 0.25);
  const high = quantile(sorted, 0.75);
  // A few trays for twenty would press all the others into two bars: the bars stop at the dearest usual price. Quartiles, because the trays do not move them.
  const limit = Math.max(high + 3 * (high - low), high * 2);
  const usual = sorted.filter((price) => price <= limit);
  // More than a few up there are a group of their own (the dozen beside the unit), and it gets its bars.
  const top = usual.length >= sorted.length * USUAL_SHARE ? usual[usual.length - 1] : sorted[sorted.length - 1];
  const step = STEPS.find((size) => Math.ceil(top / size) - Math.floor(min / size) <= MOST_BARS);
  if (!step) return null;
  const from = Math.floor(min / step) * step;
  const to = Math.ceil(top / step) * step;
  const size = (to - from) / step;
  if (size < FEWEST_BARS) return null;
  const bars = Array.from({ length: size }, (_, index) => ({ start: from + index * step, end: from + (index + 1) * step, places: 0 }));
  for (const price of sorted) bars[Math.min(Math.floor((price - from) / step), size - 1)].places += 1;
  return { prices: sorted, from, to, step, bars, low, high };
}

/** Where the two handles stand for a range: inside the bars, and never one on the other. */
export function handlesOf({ from, to, step }: PriceSpread, { min, max }: PriceRange): [number, number] {
  const low = Math.min(Math.max(min ?? from, from), to - step);
  return [low, Math.max(Math.min(max ?? to, to), low + step)];
}

/** The range two handles ask for. One left at its end does not cut, so the dearest places stay in. */
export function rangeOfHandles({ from, to }: PriceSpread, [low, high]: readonly [number, number]): PriceRange {
  return { min: low > from ? low : undefined, max: high < to ? high : undefined };
}

/** The range after a handle moved. The end that did not move keeps what was typed or shared, even where no handle can stand. */
export function rangeAfter(spread: PriceSpread, range: PriceRange, handles: readonly [number, number]): PriceRange {
  const before = handlesOf(spread, range);
  const asked = rangeOfHandles(spread, handles);
  const min = handles[0] === before[0] ? range.min : asked.min;
  const max = handles[1] === before[1] ? range.max : asked.max;
  return min && max && min > max ? asked : { min, max };
}

/** What the dark bars cover with nothing chosen: the middle half of the places, or the whole bar of the price they share. */
export function middleOf({ bars, low, high }: PriceSpread): [number, number] {
  if (low < high) return [low, high];
  const bar = bars.find(({ end }) => low < end) ?? bars[bars.length - 1];
  return [bar.start, bar.end];
}

/** The part of a bar inside [low, high], as CSS percentages: a range that ends halfway through a bar fills half of it. */
export function filled({ start, end }: PriceBar, low: number, high: number): { left: number; width: number } {
  const share = (price: number) => Math.min(Math.max((price - start) / (end - start), 0), 1) * 100;
  return { left: share(low), width: Math.max(share(high) - share(low), 0) };
}
