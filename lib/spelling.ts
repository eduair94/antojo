import { normalize } from './text';

/**
 * Spelling help for searches that find nothing ("chivto" → "chivito").
 * Pure: the vocabulary comes from the dish names, built by the caller.
 */

/** Words shorter than this are left alone ("de", "con", "al", "ojo"): too many neighbours. */
const MIN_WORD = 4;

/** Edits allowed for a word of this length: one for short words, two from seven letters on. */
export function allowedEdits(length: number): number {
  return length >= 7 ? 2 : 1;
}

/**
 * Optimal string alignment distance (Levenshtein plus swapping two neighbours,
 * the usual typo), or `max + 1` as soon as it is certain to exceed `max`.
 */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before: number[] = [];
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let value = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) value = Math.min(value, before[j - 2] + 1);
      current[j] = value;
      best = Math.min(best, value);
    }
    if (best > max) return max + 1;
    before = previous;
    previous = current;
  }
  return previous[b.length];
}

/** How many somebody wants, before the food: "100 sandwiches surtidos", "3 docenas de empanadas". */
const HOW_MANY = /^\d{1,4} (?:(?:docenas?|unidades|porciones) )?(?:de )?(?=[a-z]{3})/;

/** The words without the number of pieces, which few menus write in a name; the same words when they have none. */
export function withoutCount(q: string): string {
  return normalize(q).replace(HOW_MANY, '');
}

/** Word → how many places sell a dish whose name has it. More places = the likelier meaning. */
export type Vocabulary = Map<string, number>;

export function buildVocabulary(entries: Iterable<{ name: string; weight: number }>): Vocabulary {
  const words: Vocabulary = new Map();
  for (const { name, weight } of entries) {
    for (const word of normalize(name).split(/[^a-z0-9]+/)) {
      if (word.length >= MIN_WORD) words.set(word, (words.get(word) ?? 0) + weight);
    }
  }
  return words;
}

/** The known word closest to `word` within its allowed edits (the most sold on a tie), or null. */
function closestWord(word: string, vocabulary: Vocabulary): string | null {
  const max = allowedEdits(word.length);
  let best: { word: string; distance: number; weight: number } | null = null;
  for (const [candidate, weight] of vocabulary) {
    const distance = editDistance(word, candidate, max);
    if (distance > max) continue;
    if (!best || distance < best.distance || (distance === best.distance && weight > best.weight)) best = { word: candidate, distance, weight };
  }
  return best?.word ?? null;
}

/**
 * The query with each unknown word replaced by the closest dish word, or null
 * when every word is already known (or none has a close match).
 */
export function correctQuery(query: string, vocabulary: Vocabulary): string | null {
  const words = normalize(query).split(' ').filter(Boolean);
  let changed = false;
  const corrected = words.map((word) => {
    if (word.length < MIN_WORD || !/^[a-z0-9]+$/.test(word) || vocabulary.has(word)) return word;
    const match = closestWord(word, vocabulary);
    if (!match) return word;
    changed = true;
    return match;
  });
  return changed ? corrected.join(' ') : null;
}
