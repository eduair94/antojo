/** What people order at each place: "De nieve", "Alfajor de nieve" and "nieve" are one. Pure, tested in tests/tops-products.test.ts. */
import type { TopEntry } from '../../lib/tops/schema';
import { normalize, productKey } from '../../lib/text';

const LIMIT = 3;
const LINKING = new Set(['de', 'del', 'con', 'al', 'a', 'la', 'el', 'los', 'las', 'un', 'una']);
/** "Hamburguesa" at a hamburger place says nothing. */
const PLAIN = new Set(['hamburguesa', 'pizza', 'muzzarella', 'burger', 'smash', 'asado', 'carne', 'pasta', 'cafe', 'helado', 'postre', 'torta', 'alfajore']);
/** The same thing written another way, or in the Portuguese of a visitor's video. */
const SPELLING: [RegExp, string][] = [
  [/\bma[sz]{1,2}ini\b/gi, 'massini'],
  [/\bgnocchis?\b/gi, 'ñoquis'],
  [/\bdoce de leite\b/gi, 'dulce de leche'],
];

const singular = (word: string) => word.replace(/s$/, '');

function key(name: string, food: ReadonlySet<string>): string {
  const own = productKey(name)
    .split(' ')
    .filter((word) => word && !LINKING.has(word))
    .map(singular)
    .filter((word) => !food.has(word));
  return own.length > 5 ? '' : own.join('');
}

export interface NamedProduct {
  product: string;
  person: string;
}

/** What at least two people order there, the most named first. */
export function products(named: readonly NamedProduct[], food: string): TopEntry['products'] {
  const words = new Set(food.split('-').map(singular));
  const seen = new Map<string, { names: Map<string, number>; people: Set<string> }>();
  for (const { product, person } of named) {
    const name = SPELLING.reduce((text, [pattern, right]) => text.replace(pattern, right), product)
      .replace(/^(la|el|los|las|una?) /i, '')
      .trim();
    const id = key(name, words);
    if (id.length < 3 || PLAIN.has(id)) continue;
    const entry = seen.get(id) ?? { names: new Map(), people: new Set() };
    entry.names.set(name, (entry.names.get(name) ?? 0) + 1);
    entry.people.add(person);
    seen.set(id, entry);
  }
  return [...seen.values()]
    .filter(({ people }) => people.size > 1)
    .sort((a, b) => b.people.size - a.people.size)
    .slice(0, LIMIT)
    .map(({ names, people }) => {
      const name = [...names].sort((a, b) => b[1] - a[1] || normalize(a[0]).localeCompare(normalize(b[0])))[0][0];
      return { name: name[0].toUpperCase() + name.slice(1), people: people.size };
    });
}
