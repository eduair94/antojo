import { normalize } from './text';

/**
 * Dishes whose name each kitchen writes its own way, because it comes from
 * another alphabet or was written down by ear: "burek", "börek" and "bureca"
 * are one pastry, and menus here use at least four spellings of it. A typo is
 * another matter (lib/spelling.ts). Pure, tested in tests/spelling-groups.test.ts.
 *
 * Singular forms without accents: the catalog matches plurals by itself. Add a
 * group only for words that mean nothing else on a menu.
 */
const GROUPS: readonly (readonly string[])[] = [
  ['borek', 'burek', 'boerek', 'boreg', 'boereg', 'bourek', 'boureka', 'bureka', 'bureca', 'byrek'],
  ['lehmeyun', 'lemeyun', 'lehmenyun', 'lemenyun', 'lahmacun', 'lahmajun', 'lahmayun'],
  ['hummus', 'humus', 'jumus'],
  ['kebab', 'kebap', 'quebab'],
  ['ceviche', 'cebiche', 'seviche'],
  ['vareniki', 'varenike', 'varenique'],
  ['strogonoff', 'strogonof', 'stroganoff', 'stroganof'],
];

const GROUP_OF = new Map(GROUPS.flatMap((group) => group.map((word) => [word, group] as const)));

/** The group of a word as typed, in singular or plural. */
const groupOf = (word: string) => GROUP_OF.get(word) ?? (word.endsWith('s') ? GROUP_OF.get(word.slice(0, -1)) : undefined);

/**
 * The same search with the other spellings of its first word that has some:
 * "burek de queso" → "borek de queso", "bureca de queso"... The singular of a
 * word typed in plural is one of them. `used` leaves out the spellings with a
 * word no menu writes.
 */
export function otherSpellings(q: string, used: (word: string) => boolean = () => true): string[] {
  const words = normalize(q).split(' ');
  const at = words.findIndex(groupOf);
  if (at < 0) return [];
  return groupOf(words[at])!
    .filter((word) => word !== words[at] && used(word))
    .map((word) => words.with(at, word).join(' '));
}

/** The same dish word in singular and plural is one search for the catalog. */
export const sameButPlural = (a: string, b: string): boolean => a.replace(/s\b/g, '') === b.replace(/s\b/g, '');
