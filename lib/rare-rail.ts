/**
 * Which rare dishes the home's row shows, and in which order. Pure: the server
 * draws the first batch, the browser asks for the next ones with the same seed
 * (/api/exoticos), so a page cached for half an hour and a batch asked for
 * later belong to one order.
 */

export const RARE_BATCH = 8;
/** The order changes this often, as the cached page does. */
const SEED_MS = 30 * 60_000;
const MAX_SEED = 0x7fff_ffff;
/** How many dishes a browser remembers having shown. */
export const MAX_SEEN = 600;

export const seedAt = (now: number): number => Math.floor(now / SEED_MS) % MAX_SEED;

/** Mulberry32: small, and the same numbers on the server and on any run. */
function randomOf(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** The items in the order of a seed (Fisher-Yates). */
export function shuffled<T>(items: readonly T[], seed: number): T[] {
  const random = randomOf(seed);
  const order = [...items];
  for (let last = order.length - 1; last > 0; last--) {
    const other = Math.floor(random() * (last + 1));
    [order[last], order[other]] = [order[other], order[last]];
  }
  return order;
}

interface Named {
  slug: string;
}

const mainWords = (slug: string) => slug.split('-').filter((word) => word.length >= 4);

/** Batches that do not repeat a main word, so eight cards are not eight ways of cooking octopus. What does not fit waits for the next one. */
export function inBatches<T extends Named>(items: readonly T[], size = RARE_BATCH): T[] {
  const ordered: T[] = [];
  let waiting = [...items];
  while (waiting.length > 0) {
    const used = new Set<string>();
    const batch: T[] = [];
    const repeats: T[] = [];
    let read = 0;
    for (; read < waiting.length && batch.length < size; read++) {
      const words = mainWords(waiting[read].slug);
      if (words.some((word) => used.has(word))) {
        repeats.push(waiting[read]);
        continue;
      }
      for (const word of words) used.add(word);
      batch.push(waiting[read]);
    }
    // Only repeats are left: they fill the batch as they come.
    batch.push(...repeats.splice(0, size - batch.length));
    ordered.push(...batch);
    waiting = [...repeats, ...waiting.slice(read)];
  }
  return ordered;
}

export interface RareBatch<T> {
  dishes: T[];
  /** Where the next batch starts; null after the last one. */
  next: number | null;
}

/** The last orders, by pool: one takes about 10 ms and every visitor of half an hour shares it. */
const orders = new WeakMap<readonly Named[], Map<number, Named[]>>();
const ORDERS_KEPT = 4;

function orderOf<T extends Named>(pool: readonly T[], seed: number): T[] {
  const kept = orders.get(pool) ?? new Map<number, Named[]>();
  orders.set(pool, kept);
  const order = (kept.get(seed) as T[] | undefined) ?? inBatches(shuffled(pool, seed));
  kept.set(seed, order);
  if (kept.size > ORDERS_KEPT) kept.delete(kept.keys().next().value!);
  return order;
}

export function rareBatch<T extends Named>(pool: readonly T[], seed: number, from = 0): RareBatch<T> {
  const end = from + RARE_BATCH;
  return { dishes: orderOf(pool, seed).slice(from, end), next: end < pool.length ? end : null };
}

/** A page may have been open, or cached, for this long and still ask for its own order. */
const SEEDS_KEPT = (7 * 86_400_000) / SEED_MS;

/** The orders a page of these days can ask for: any other seed is somebody trying numbers. */
export const isRecentSeed = (seed: number, now: number): boolean => seed <= seedAt(now) + 1 && seed >= seedAt(now) - SEEDS_KEPT;

/** What /api/exoticos was asked; null when it is not a question of this row. */
export function parseRareQuery(query: URLSearchParams): { seed: number; from: number } | null {
  const [seed, from] = ['semilla', 'desde'].map((name) => (/^\d{1,10}$/.test(query.get(name) ?? '') ? Number(query.get(name)) : NaN));
  return seed <= MAX_SEED && from <= 10_000 && from % RARE_BATCH === 0 ? { seed, from } : null;
}

export const rareHref = (seed: number, from: number): string => `/api/exoticos?semilla=${seed}&desde=${from}`;

/** The same dishes, those this browser has not shown yet first. */
export function unseenFirst<T extends Named>(dishes: readonly T[], seen: ReadonlySet<string>): T[] {
  return [...dishes.filter(({ slug }) => !seen.has(slug)), ...dishes.filter(({ slug }) => seen.has(slug))];
}

/** The dishes already shown as stored, newest last; anything odd is dropped. */
export function parseSeen(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set(value.filter((slug): slug is string => typeof slug === 'string' && slug.length <= 120))].slice(-MAX_SEEN) : [];
}

/** Adds dishes just shown; one shown again counts as new, so the oldest is the first forgotten. */
export function addSeen(seen: readonly string[], slugs: readonly string[]): string[] {
  const now = new Set(slugs);
  return [...seen.filter((slug) => !now.has(slug)), ...now].slice(-MAX_SEEN);
}
