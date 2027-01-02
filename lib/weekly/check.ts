import { partsOf, type WeeklyFacts, type WeeklyWords } from './schema';

/**
 * What stops a note before it is published. Nobody reads it first (owner,
 * 2027-01-01), so a figure or a claim the facts do not hold must not pass.
 * Pure, tested in tests/weekly.test.ts.
 */

/** A title of up to 51 characters fits in a search result with the site's name (lib/seo.ts). */
const LIMITS = { title: [20, 51], intro: [120, 700], words: [40, 420] } as const;

/** Words that promise, guess or claim a visit nobody made. Letters by \p{L}: for \b an "ó" is no letter, so "abrió" would pass. */
const BANNED =
  /(?<!\p{L})(imperdibles?|incre[ií]bles?|espectacular(es)?|el mejor de|los mejores de|garantiza\p{L}*|probamos|fuimos|visitamos|recorrimos|comimos|reci[eé]n abiert[oa]s?|abren?|abri[oó]|abrieron|(locales?|lugar(es)?) nuevos?|nuev[oa]s? (locales?|lugar(es)?)|inaugur\p{L}*|apertura\p{L}*|higiene|intoxic\p{L}*)(?!\p{L})/iu;

/** "1.290" and "25,5" as numbers. */
const numbersIn = (text: string): number[] => [...text.matchAll(/\d+(?:\.\d{3})*(?:,\d+)?/g)].map(([raw]) => Number(raw.replace(/\.(?=\d{3})/g, '').replace(',', '.')));

const ADDRESSES = new Set(['href', 'topHref', 'url', 'photo']);

function factNumbers(facts: WeeklyFacts): Set<number> {
  const found = new Set<number>();
  const walk = (value: unknown): void => {
    if (typeof value === 'number') found.add(Math.abs(value));
    else if (typeof value === 'string') numbersIn(value).forEach((number) => found.add(number));
    else if (Array.isArray(value)) {
      found.add(value.length);
      value.forEach(walk);
    } else if (value && typeof value === 'object')
      // The digits of an address are no fact: "/local/658816" must not allow a 658816.
      for (const [key, inner] of Object.entries(value)) if (!ADDRESSES.has(key)) walk(inner);
  };
  walk(facts);
  return found;
}

const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** Words many places share: they tell none apart. */
const COMMON = new Set(['pizzeria', 'heladeria', 'confiteria', 'panaderia', 'parrillada', 'cafe', 'burger', 'punta', 'este', 'centro', 'pizza', 'pizzas', 'sushi', 'casa']);
const wordsOf = (name: string): string[] => (plain(name).match(/[\p{L}\d]+/gu) ?? []).filter((word) => word.length >= 4 && !COMMON.has(word));

/** Every fact with a figure of its own, and the names that may stand beside that figure. */
function owners({ branches, ups, downs, offers, cards, picks }: WeeklyFacts): { names: string[]; products: string[]; numbers: Set<number> }[] {
  return [
    ...branches.map(({ name, lines, sells }) => ({ names: [name], products: sells.map((line) => line.name), numbers: [lines, ...sells.map((line) => line.price)] })),
    ...[...ups, ...downs, ...offers].map(({ place, product, before, price, pct }) => ({ names: [place], products: [product], numbers: [before, price, Math.abs(pct)] })),
    ...cards.map(({ place, bank, label, cap }) => ({ names: [place, bank], products: [], numbers: numbersIn(`${label} ${cap ?? ''}`) })),
    ...picks.map(({ place, people, inFavour }) => ({ names: [place], products: [], numbers: [people, inFavour] })),
  ].map(({ names, products, numbers }) => ({ names, products, numbers: new Set(numbers) }));
}

/**
 * Prices and percentages that stand beside no name they belong to: a figure
 * taken from another place reads as true and is not. In the title, where the
 * place may not fit, the product is enough.
 */
function strayFigures(text: string, facts: WeeklyFacts, inTitle: boolean): string[] {
  const all = owners(facts);
  return text.split(/(?<=[.:;])\s+/).flatMap((sentence) => {
    const said = new Set(wordsOf(sentence));
    const isNamed = (name: string) => plain(sentence).includes(plain(name)) || wordsOf(name).some((word) => said.has(word));
    return [...sentence.matchAll(/\$\s?[\d.]+\d|\d+(?:,\d+)?\s?%/g)]
      .map(([raw]) => raw)
      .filter((raw) => {
        const [figure] = numbersIn(raw);
        // One that no fact holds is reported as such already.
        return (
          all.some(({ numbers }) => numbers.has(figure)) &&
          !all.some(({ names, products, numbers }) => numbers.has(figure) && (names.some(isNamed) || (inTitle && products.some(isNamed))))
        );
      });
  });
}

/** Why a note cannot go out; empty when it can. */
export function problems({ title, intro, words }: WeeklyWords, facts: WeeklyFacts): string[] {
  const known = factNumbers(facts);
  const found: string[] = [];
  const look = (name: string, text: string, [min, max]: readonly [number, number]) => {
    if (text.length < min || text.length > max) found.push(`${name}: ${text.length} caracteres, tiene que tener entre ${min} y ${max}`);
    for (const number of numbersIn(text)) if (!known.has(number)) found.push(`${name}: la cifra ${number} no está en los hechos`);
    for (const figure of strayFigures(text, facts, name === 'title')) found.push(`${name}: «${figure}» no está junto al nombre de su local o su banco`);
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
