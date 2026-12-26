import { IGNORED_WORDS } from './text';

/**
 * Name searches for a dish. The catalog's name search requires every word of
 * the query, and a dish page reads one page of rows per search, so a broad
 * word ("roll" for "kina roll") fills that page with other dishes and the
 * dish itself never shows. These rules pick the words that find the dish's
 * own product names and little else. Pure functions only.
 */

/**
 * Words the catalog's name search should not require ("pulpo a la gallega" → pulpo, gallega).
 * The ones the catalog skips must all be here: a search made of one of them ("una") is an
 * error to it, and that dish's page answered 500 on every visit.
 */
const STOP_WORDS = new Set([...IGNORED_WORDS, 'sin', 'promo', 'oferta', 'nuevo', 'nueva']);

/** The words of a product key a name search can use: no stop words, no bare numbers, no repeats. */
export function queryWords(key: string): string[] {
  return [...new Set(key.split(' ').filter((word) => word.length >= 2 && !STOP_WORDS.has(word) && !/^\d+$/.test(word)))];
}

/** In how many product keys each word appears. */
export function wordFrequency(keys: Iterable<string>): Map<string, number> {
  const frequency = new Map<string, number>();
  for (const key of keys) for (const word of queryWords(key)) frequency.set(word, (frequency.get(word) ?? 0) + 1);
  return frequency;
}

/** Most searches a dish page sends; each is one more catalog read. */
export const MAX_DISH_QUERIES = 4;
/** Up to this many names, every name is worth its own search. */
const SMALL_DISH = 10;

/**
 * One-word searches that together find every product name of a dish (`keys`),
 * preferring words that belong to the dish: a word's score is how many names
 * still unfound it finds, times the share of all catalog names holding that
 * word that are this dish's (`catalog`, from wordFrequency over every name).
 * "kina roll" and "kina" give "kina", not "roll", which thousands of rolls share.
 * On a dish with many names, a further search must find at least two of them.
 * Returns `fallback` when the dish has no usable word. `weights` says how much
 * finding a name is worth (one each without it), see familyQueries.
 */
export function dishQueries(
  keys: readonly string[],
  catalog: ReadonlyMap<string, number>,
  fallback: string,
  max = MAX_DISH_QUERIES,
  weights?: ReadonlyMap<string, number>,
): string[] {
  const remaining = keys.map((key) => ({ words: new Set(queryWords(key)), weight: weights?.get(key) ?? 1 })).filter(({ words }) => words.size > 0);
  const own = wordFrequency(keys);
  const queries: string[] = [];
  while (remaining.length > 0 && queries.length < max) {
    const found = new Map<string, number>();
    for (const { words, weight } of remaining) for (const word of words) found.set(word, (found.get(word) ?? 0) + weight);
    let best: string | null = null;
    let bestScore = 0;
    for (const [word, hits] of found) {
      // On a dish with many names, one more search must find more than one odd spelling to be worth a read.
      if (queries.length > 0 && hits < 2 && keys.length > SMALL_DISH) continue;
      const share = (own.get(word) ?? 0) / Math.max(catalog.get(word) ?? 0, own.get(word) ?? 1);
      const score = hits * share;
      // Ties go to the longer word: it is the more specific one.
      if (score > bestScore || (score === bestScore && best !== null && word.length > best.length)) {
        best = word;
        bestScore = score;
      }
    }
    if (!best) break;
    queries.push(best);
    for (let index = remaining.length - 1; index >= 0; index--) if (remaining[index].words.has(best)) remaining.splice(index, 1);
  }
  return queries.length > 0 ? queries : [fallback];
}

/** Below this share of its places, a base dish's searches are chosen again. */
const ENOUGH_PLACES = 0.8;

/**
 * The searches of a base dish, whose names are those of all its variants.
 * Counting names misses a variant many places sell under few names ("Kebab
 * árabe", 36 of the 40 places with kebab, under one name): when the usual
 * choice finds too few `places` (how many each name brings), names are
 * weighed by them, and the choice that finds more stays. Measured on the
 * 2026-12-26 catalog: weighing always would lose places in 21 of 469 dishes.
 */
export function familyQueries(places: ReadonlyMap<string, number>, catalog: ReadonlyMap<string, number>, fallback: string): string[] {
  const names = [...places.keys()];
  const byNames = dishQueries(names, catalog, fallback);
  const total = names.reduce((sum, name) => sum + places.get(name)!, 0);
  const found = (queries: string[]) => names.reduce((sum, name) => (queryWords(name).some((word) => queries.includes(word)) ? sum + places.get(name)! : sum), 0);
  if (found(byNames) >= total * ENOUGH_PLACES) return byNames;
  const byPlaces = dishQueries(names, catalog, fallback, MAX_DISH_QUERIES, places);
  return found(byPlaces) > found(byNames) ? byPlaces : byNames;
}
