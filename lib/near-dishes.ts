import { queryWords } from './dish-query';
import { normalize } from './text';

/**
 * The dishes closest to a search that found nothing ("tarta de zanahoria y
 * panceta" → "Tarta de zanahoria y queso"). Nobody sells exactly that, but a
 * page with nothing to tap is where the visit ends. Pure: the caller brings
 * the dishes; lib/taxonomy `nearDishes` uses the whole index.
 */

/** "Tartas" and "tarta" are one word; symbols and the words the catalog skips are none. */
export function dishWords(text: string): string[] {
  const clean = normalize(text).replace(/[^a-z0-9]+/g, ' ');
  return [...new Set(queryWords(clean).map((word) => (word.length > 3 ? word.replace(/s$/, '') : word)))];
}

export interface WordedDish<T> {
  dish: T;
  words: ReadonlySet<string>;
  /** How many places sell it. */
  places: number;
}

export interface DishWords<T> {
  dishes: WordedDish<T>[];
  /** In how many dish names each word appears: the rarer, the more it says. */
  frequency: ReadonlyMap<string, number>;
}

export function indexDishWords<T>(dishes: Iterable<{ dish: T; name: string; places: number }>): DishWords<T> {
  const frequency = new Map<string, number>();
  const worded = [...dishes].map(({ dish, name, places }) => {
    const words = new Set(dishWords(name));
    for (const word of words) frequency.set(word, (frequency.get(word) ?? 0) + 1);
    return { dish, words, places };
  });
  return { dishes: worded, frequency };
}

/** Of what a search says, the least a dish has to share with it: under this it is another food ("té" for "hoy te quiero"). */
const ENOUGH = 0.4;
/** The first word says what kind of food it is: a "milanesa rellena de nuez" is closer to a milanesa than to ravioli with nuts. */
const FIRST_WORD = 1.5;
/** How much the words a dish has and nobody asked for push it down. */
const EXTRA_WORDS = 0.35;

/** Dishes that share the most telling words with a search, closest first; empty when none is close. */
export function closestDishes<T>(search: string, { dishes, frequency }: DishWords<T>, limit = 4): T[] {
  const asked = dishWords(search);
  const worth = (word: string) => Math.log(1 + dishes.length / ((frequency.get(word) ?? 0) + 0.5));
  const sum = (words: Iterable<string>, of: (word: string) => number = worth) => [...words].reduce((total, word) => total + of(word), 0);
  const inOrder = (word: string) => worth(word) * (word === asked[0] ? FIRST_WORD : 1);
  const [all, allInOrder] = [sum(asked), sum(asked, inOrder)];
  return dishes
    .flatMap(({ dish, words, places }) => {
      const shared = asked.filter((word) => words.has(word));
      if (shared.length === 0) return [];
      // "Asado" for "asado con cuero del interior": the food itself, whatever else was asked.
      const theFood = shared[0] === asked[0] && shared.length === words.size;
      if (!theFood && sum(shared) / all < ENOUGH) return [];
      const extra = 1 - sum(shared) / sum(words);
      return [{ dish, places, score: Math.round((sum(shared, inOrder) / allInOrder) * (1 - EXTRA_WORDS * extra) * 100) }];
    })
    .sort((a, b) => b.score - a.score || b.places - a.places)
    .slice(0, limit)
    .map(({ dish }) => dish);
}
