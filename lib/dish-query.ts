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
 * Returns `fallback` when the dish has no usable word.
 */
export function dishQueries(keys: readonly string[], catalog: ReadonlyMap<string, number>, fallback: string, max = MAX_DISH_QUERIES): string[] {
  const remaining = keys.map((key) => new Set(queryWords(key))).filter((words) => words.size > 0);
  const own = wordFrequency(keys);
  const queries: string[] = [];
  while (remaining.length > 0 && queries.length < max) {
    const found = new Map<string, number>();
    for (const words of remaining) for (const word of words) found.set(word, (found.get(word) ?? 0) + 1);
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
    for (let index = remaining.length - 1; index >= 0; index--) if (remaining[index].has(best)) remaining.splice(index, 1);
  }
  return queries.length > 0 ? queries : [fallback];
}
