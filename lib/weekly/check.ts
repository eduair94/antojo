import { partsOf, type WeeklyFacts, type WeeklyWords } from './schema';

/**
 * What stops a note before it is published. Nobody reads it first (owner,
 * 2027-01-01), so a figure or a claim the facts do not hold must not pass.
 * Pure, tested in tests/weekly.test.ts.
 */

const LIMITS = { title: [20, 70], intro: [120, 700], words: [40, 420] } as const;

/** Words that promise, guess or claim a visit nobody made. Letters by \p{L}: for \b an "ó" is no letter, so "abrió" would pass. */
const BANNED =
  /(?<!\p{L})(imperdibles?|incre[ií]bles?|espectacular(es)?|el mejor de|los mejores de|garantiza\p{L}*|probamos|fuimos|visitamos|recorrimos|comimos|reci[eé]n abiert[oa]s?|abri[oó]|abrieron|inaugur\p{L}*|apertura\p{L}*|higiene|intoxic\p{L}*)(?!\p{L})/iu;

/** "1.290" and "25,5" as numbers. */
const numbersIn = (text: string): number[] => [...text.matchAll(/\d+(?:\.\d{3})*(?:,\d+)?/g)].map(([raw]) => Number(raw.replace(/\.(?=\d{3})/g, '').replace(',', '.')));

function factNumbers(facts: WeeklyFacts): Set<number> {
  const found = new Set<number>();
  const walk = (value: unknown): void => {
    if (typeof value === 'number') found.add(Math.abs(value));
    else if (typeof value === 'string') numbersIn(value).forEach((number) => found.add(number));
    else if (Array.isArray(value)) {
      found.add(value.length);
      value.forEach(walk);
    } else if (value && typeof value === 'object') Object.values(value).forEach(walk);
  };
  walk(facts);
  return found;
}

/** Why a note cannot go out; empty when it can. */
export function problems({ title, intro, words }: WeeklyWords, facts: WeeklyFacts): string[] {
  const known = factNumbers(facts);
  const found: string[] = [];
  const look = (name: string, text: string, [min, max]: readonly [number, number]) => {
    if (text.length < min || text.length > max) found.push(`${name}: ${text.length} caracteres, tiene que tener entre ${min} y ${max}`);
    for (const number of numbersIn(text)) if (!known.has(number)) found.push(`${name}: la cifra ${number} no está en los hechos`);
    const banned = BANNED.exec(text);
    if (banned) found.push(`${name}: no uses «${banned[0]}»`);
    // A creator's handle may hold an underscore ("@re_comiendo_").
    if (/https?:|www\.|[<>*_#]/.test(text.replace(/@[\w.]+/g, ''))) found.push(`${name}: sin enlaces ni formato`);
  };
  look('title', title, LIMITS.title);
  look('intro', intro, LIMITS.intro);
  for (const part of partsOf(facts)) look(part, words[part] ?? '', LIMITS.words);
  return found;
}
