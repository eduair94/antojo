import { nameFit, nameWords } from './contact-match';

/**
 * Whether a brand with card discounts and a place of this site are one
 * business, by their names and how far apart their two points are. Pure, tested in
 * tests/discount-match.test.ts; lib/card-discounts.ts looks the places up with it.
 *
 * A discount that does not exist is worse than none, so a looser name needs a
 * closer point, and what only a person can tell is in SAME_BUSINESS. Before
 * loosening anything here, list the pairs it adds on the live data and read them all.
 */

/** The same business across the two maps: its points differ by this much in a shopping centre (Montevideo Shopping 154 m, Punta Shopping 197 m). */
export const SAME_METERS = 200;
/** Names reviewed by hand, and one name whole in both, however short. */
const KNOWN_METERS = 60;
/** One letter of difference in a long name. */
const TYPO_METERS = 30;
/** Where only the spot tells: "Café del Jardín" and "Restaurante Jardín" may be two places. */
const DOOR_METERS = 15;

/** Kinds of business that exclude each other: a brand's bar is not the ice cream shop next door. */
const KINDS = new Set([
  'restaurante',
  'restaurant',
  'bar',
  'cafe',
  'cafeteria',
  'parrilla',
  'parrillada',
  'pizzeria',
  'pizzas',
  'empanadas',
  'rotiseria',
  'panaderia',
  'heladeria',
  'sushi',
]);
/** More words that say what a place is, not which one. */
const MORE_KINDS = new Set([
  ...KINDS,
  'resto',
  'restoran',
  'restaurate',
  'parador',
  'hotel',
  'bodega',
  'bodegon',
  'pub',
  'coffee',
  'pizza',
  'pastas',
  'burger',
  'burgers',
  'chiviteria',
  'confiteria',
  'pasteleria',
  'postre',
  'heladerias',
  'helado',
  'helados',
  'artesanales',
  'licoreria',
  'cerveza',
  'cerveceria',
]);
const SMALL = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'lo', 'y', 'e', 'and', 'the', 'en', 'at', 'by', 'x']);

/**
 * One business under two names, which no rule could tell from two neighbours:
 * the brand, and the words that open the place's name. Each pair was looked at
 * on the live data of 2027-01-01, where the two points are 0 to 57 m apart.
 */
const SAME_BUSINESS: readonly (readonly [brand: string, place: string])[] = [
  ['Montevideo Beer Company', 'MBC'],
  ['Popu', 'Natural y popular El Popu'],
  ['El Popu', 'Natural y popular El Popu'],
  ['Narakan', 'Pueblo Narakan'],
  ['La Chingada', 'El Jardín de La Chingada'],
  ['Fratelli Bar de Pastas', 'Fábrica de pastas Fratelli'],
  ['Familia Deicas', 'Bodega Familia Deicas'],
  ['Parrilla Club Trouville', 'Parrillada Trouville'],
  ['Resto Club Balleneros', 'Restaurant Balleneros'],
  ['Sofitel 1921', '1921 Restaurant'],
  ['Que Rico', "Q'Rico Buffet"],
  ['Teresa y Héctor', 'TH - Teresa y Hector'],
  ['Zunino Patisserie', 'Cafe de la Mansa Zunino'],
  ['Viasono Jardín', 'Viasono Caffé'],
  ['Parrilla Trouville', 'Parrillada Trouville'],
  ['Restaurant el Timón', 'Resto Pizzería Al Timón'],
  ['Izakaya', 'Minibā izakaya'],
  ['La Perrera', 'La Perre'],
  ['Dandy Beach', 'Dandy La Barra'],
  ['Parador El Paso', 'Parrillada El Paso'],
  ['Parador La Balsa', 'La Balsa Restaurante y Lodge'],
];
/** Names that look alike on one point and are two businesses, or nobody can tell. */
const TWO_BUSINESSES: readonly (readonly [brand: string, place: string])[] = [
  // An ice cream shop called "Las Palmas" stands 291 m away.
  ['Las Palmas', 'La Palma'],
];
const known = new Map<string, string[][]>();
for (const [brand, place] of SAME_BUSINESS) {
  const key = nameWords(brand).join(' ');
  known.set(key, [...(known.get(key) ?? []), nameWords(place)]);
}

/**
 * Brands the source lists without an address and that have one place here, by
 * the words of their name. The others it lists so have none (2027-01-01).
 */
export const BRAND_POINTS: ReadonlyMap<string, { lat: number; lng: number }> = new Map([
  ['pastrami', { lat: -34.9252133, lng: -56.1572409 }],
  ['481 gourmet', { lat: -34.944813, lng: -54.935073 }],
  ['humos', { lat: -34.945145, lng: -54.936206 }],
]);

/**
 * Chains whose discount holds at all their branches: the source gives one
 * offer, the same for each address, and lists at least 7 of every 10 branches this site
 * has (Grido: 139 of 169 on 2027-01-01), so the missing ones are addresses it
 * does not know. Not here: La Pasiva (17 of 47) and McDonald's (11 of 70), where
 * only some branches take part. A branch with an entry of its own never gets here.
 */
const WHOLE_CHAINS: readonly string[] = [
  'Grido',
  'Subway',
  'Bocatti',
  'Burger King',
  'Freddo',
  'Porto Vanila',
  'La Cigale',
  'Chelato',
  'Medialunas Calentitas',
  'Rodelú',
  'Emporio de los Sándwiches',
  'Desmadre',
  'Pecas',
  'Burger Time',
  'Ola Poke',
  'Rudy Burgers',
  'Gelatería del Club',
  'Rigor Pizza',
  'Plaza de Chueca',
  'Lagándara by Emporio',
  'Cibo',
  'Hoy Te Quiero',
  'Oro del Rhin',
];
/**
 * Businesses the source has at an old or wrong address, and that are in the
 * same town under the same name: brand, the words that open the name here (all
 * of it when it is one word), town. Looked at one by one on 2027-01-01.
 */
const MOVED: readonly (readonly [brand: string, place: string, city: string])[] = [
  ['Zazú', 'Zazú Puerto', 'punta-del-este'],
  ['Heladería Angelote', 'Angelote - Buffet de Helados', 'piriapolis'],
  ['Magic', 'Restaurant y Pizzería Magic', 'artigas'],
  ['Resto Bar el Gamo', 'Restaurante El Gamo', 'tacuarembo'],
  ['Mc Lucas', 'Mc Lucas', 'paysandu'],
  ['Moby Dick', 'Moby Dick', 'punta-del-este'],
  ['Sushimi', 'SU SHI MI', 'punta-del-este'],
  ['Sushimi', 'Sushimi Asian', 'punta-del-este'],
  ['EL Punto del Sabor Paysandu', 'El Punto del Sabor', 'paysandu'],
  ['Gonza Food', 'Gonza Food', 'maldonado'],
  ['Calentitas Empanadas', 'Calentitas Empanadas', 'punta-del-este'],
  ['Calentitas Empanadas', 'Calentitas Empanadas', 'maldonado'],
  ['Nihon Sushi', 'Nihon Sushi', 'punta-del-este'],
  ['Restaurante VyB', 'Parrilla Vyb', 'punta-del-este'],
  ['Ambar', 'AMBar', 'punta-del-este'],
  ['Cardenal', 'Cardenal Café', 'montevideo'],
  ['Pier 21', 'Pier 21', 'montevideo'],
  ['La Bohemia', 'La Bohemia', 'punta-del-diablo'],
  ['Deli (Hyatt Centric)', 'Deli', 'montevideo'],
  ['Moderno Bar (Hyatt Centric)', 'Moderno Bar', 'montevideo'],
  ['Figari Bistró', 'Figari Bistro', 'montevideo'],
  ['Helados Zero', 'Zero Helados', 'montevideo'],
  ['Portofino Café', 'Portofino Café', 'ciudad-de-la-costa'],
  ['Portofino Café', 'Portofino Café', 'san-jose-de-carrasco'],
  ['Forno di Roma', 'Forno di Roma', 'punta-del-este'],
  ['Chester House', 'Chesterhouse', 'montevideo'],
  ['Chester House', 'Chesterhouse Wtc', 'montevideo'],
  ['Chester House', 'Chesterhouse Zonamérica', 'montevideo'],
  ['Cruz del Sur', 'Cruz del Sur Cocina', 'faro-de-jose-ignacio'],
  ['El Fogón', 'El Fogón', 'juan-l-lacaze'],
  ['Bar el Famoso', 'El Famoso', 'montevideo'],
  ['Club de Pesca en La Coronilla', 'Club de Pesca', 'la-coronilla'],
];
/** Places that open with a chain's name and are another business: chain, town. "Rodelu" there is a bakery, and the chain sells pizza. */
const OTHER_BUSINESS: readonly (readonly [chain: string, city: string])[] = [['Rodelú', 'jose-batlle-y-ordonez']];
const keyOf = (name: string) => nameWords(name).join(' ');
const moved = MOVED.map(([brand, place, city]) => ({ key: keyOf(brand), words: nameWords(place), city }));
const chains = WHOLE_CHAINS.map((name) => nameWords(name));
const apart = new Set(TWO_BUSINESSES.map((names) => names.map((name) => nameWords(name).join(' ')).join('|')));

const opens = (words: readonly string[], longer: readonly string[]) => words.length <= longer.length && words.every((word, index) => longer[index] === word);

/** "El Asador (José Ignacio)" → "El Asador": what is in brackets says where. */
const withoutBrackets = (name: string) => name.replace(/\([^()]*\)/g, ' ');

/** The words that say which business it is. The city is left out when it is named whole: "Rincón del Este" is not in Punta del Este. */
function ownWords(name: string, city: readonly string[]): string[] {
  const all = nameWords(name);
  const at = city.length > 0 ? all.findIndex((_, index) => city.every((word, step) => all[index + step] === word)) : -1;
  const own = (words: string[]) => words.filter((word) => !MORE_KINDS.has(word) && !SMALL.has(word));
  const elsewhere = at < 0 ? [] : own([...all.slice(0, at), ...all.slice(at + city.length)]);
  return elsewhere.length > 0 ? elsewhere : own(all);
}

/** How a name sounds in Uruguay: "Dany" and "Dani", "Bouza" and "Bousa", "Cherry's" and "Cherry". */
function sound(text: string): string {
  return text
    .replace(/(.)\1+/g, '$1')
    .replace(/y/g, 'i')
    .replace(/gu(?=[ei])/g, 'g')
    .replace(/z/g, 's')
    .replace(/qu|q|c(?=[aou]|$)/g, 'k')
    .replace(/h/g, '')
    .replace(/v/g, 'b')
    .replace(/s$/, '');
}

/** Letters to add, drop or change to turn one text into the other; `most + 1` when they are more. */
export function letterChanges(a: string, b: string, most: number): number {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return Math.min(row[b.length], most + 1);
}

/** Nearly the same letters, in names long enough for that to mean something: "Perrera" is not "Pedrera". */
function isTypo(a: string, b: string): boolean {
  const length = Math.min(a.length, b.length);
  const most = length >= 9 ? 2 : length >= 8 ? 1 : 0;
  return most > 0 && letterChanges(a, b, most) <= most;
}

const kindsOf = (words: readonly string[]) => words.filter((word) => KINDS.has(word));
/** Each name says a kind of business and they share none. */
function kindsDiffer(brandWords: readonly string[], placeWords: readonly string[]): boolean {
  const [brand, place] = [kindsOf(brandWords), kindsOf(placeWords)];
  return brand.length > 0 && place.length > 0 && !brand.some((kind) => place.includes(kind));
}

/** The plain rule: a brand opens the place's name ("Freddo", "Freddo - Portones"). */
function byFirstWords(brand: string, name: string, city: readonly string[]): number {
  const match = nameFit(brand, name);
  if (!match || match.fit === 'inside') return 0;
  const [brandWords, placeWords] = [nameWords(brand), nameWords(name)];
  if (brandWords.join('') === placeWords.join('')) return SAME_METERS;
  // "Heladería Atlántida" is not "Atlántida Beer Company".
  if (match.words.every((word) => city.includes(word))) return 0;
  if (kindsDiffer(brandWords, placeWords)) return DOOR_METERS;
  // What is left of "Burger King" without the kind of food opens "King Sao 1965".
  if (match.words.join('').length < 5 && brandWords.some((word) => !KINDS.has(word) && !SMALL.has(word) && !placeWords.includes(word))) return DOOR_METERS;
  // The place's name is the shorter one: "Emporio Café" is not "Emporio de los Sándwiches".
  if (match.fit === 'prefix' && nameFit(brand, match.words.join(' '))?.fit !== 'same') return DOOR_METERS;
  return SAME_METERS;
}

/** The same name written otherwise: joined up, misspelled, with more words for the kind of place, or in another order. */
function byOwnWords(brand: string, name: string, city: readonly string[]): number {
  const [brandWords, placeWords] = [nameWords(withoutBrackets(brand)), nameWords(withoutBrackets(name))];
  const [brandAll, placeAll] = [brandWords.join(''), placeWords.join('')];
  if (brandAll.length >= 3 && brandAll === placeAll) return KNOWN_METERS;
  const [own, theirs] = [ownWords(withoutBrackets(brand), city), ownWords(withoutBrackets(name), city)];
  if (own.length === 0 || theirs.length === 0 || own.every((word) => city.includes(word))) return 0;
  const [ours, its] = [own.join(''), theirs.join('')];
  const sure = kindsDiffer(brandWords, placeWords) ? DOOR_METERS : SAME_METERS;
  // "BBC Burger & Sushi" says it whole, kinds included: no other business opens its name with all that.
  if (brandWords.length >= 2 && brandAll.length >= 8 && opens(brandWords, placeWords)) return sure;
  if (ours === its) return ours.length >= 4 ? sure : DOOR_METERS;
  if (Math.min(ours.length, its.length) >= 4 && sound(ours) === sound(its)) return Math.min(sure, KNOWN_METERS);
  if (isTypo(ours, its) || isTypo(brandAll, placeAll)) return Math.min(sure, TYPO_METERS);
  // "Brot Haus" in "Brothaus - Tu Panadería Alemana".
  if (ours.length >= 7 && its.startsWith(ours)) return Math.min(sure, KNOWN_METERS);
  const [shorter, longer] = own.length <= theirs.length ? [own, theirs] : [theirs, own];
  const letters = shorter.join('').length;
  // From here the spot decides. Four letters or fewer inside a longer name are any word ("Rosa" in "La Panera Rosa").
  if (opens(shorter, longer) && (letters >= 5 || (letters < 4 && letters > 1))) return DOOR_METERS;
  if (shorter.length >= 2 && shorter.every((word) => longer.includes(word))) return DOOR_METERS;
  return 0;
}

interface Glance {
  /** The words that are no kind of place nor an article. */
  own: ReadonlySet<string>;
  /** How the name starts, with and without those. */
  starts: readonly string[];
}
const glances = new Map<string, Glance>();
const MAX_GLANCES = 30_000;

function glance(name: string): Glance {
  const before = glances.get(name);
  if (before) return before;
  const words = nameWords(name);
  const own = words.filter((word) => !MORE_KINDS.has(word) && !SMALL.has(word));
  const seen: Glance = { own: new Set(own), starts: [words, own].flatMap((some) => [some.join('').charAt(0), sound(some.join('')).charAt(0)]) };
  if (glances.size >= MAX_GLANCES) glances.clear();
  glances.set(name, seen);
  return seen;
}

/**
 * Whether two names are worth comparing: they share a word of their own or
 * start with the same letter. A street of Pocitos has hundreds of places
 * around one point, and reading each pair whole took 2 ms a place.
 */
function mayFit(brand: string, name: string): boolean {
  const [a, b] = [glance(brand), glance(name)];
  if (a.own.size === 0 || b.own.size === 0 || a.starts.some((start) => b.starts.includes(start))) return true;
  for (const word of a.own) if (b.own.has(word)) return true;
  return false;
}

/**
 * How far apart a brand and a place may be and still be one, or 0 when their
 * names say they are not. Measured on 2027-01-01 against 21,000 places.
 */
export function reachOf(brand: string, { name, city }: { name: string | null; city?: string | null }): number {
  if (!name || !mayFit(brand, name)) return 0;
  const cityWords = nameWords((city ?? '').replaceAll('-', ' '));
  const plain = byFirstWords(brand, name, cityWords);
  if (plain === SAME_METERS) return plain;
  const [brandKey, placeWords] = [nameWords(brand).join(' '), nameWords(name)];
  if (apart.has(`${brandKey}|${placeWords.join(' ')}`)) return 0;
  if (known.get(brandKey)?.some((words) => opens(words, placeWords))) return KNOWN_METERS;
  return Math.max(plain, byOwnWords(brand, name, cityWords));
}

/** The chain of WHOLE_CHAINS a name says, after words for its kind at most: "Heladería La Cigale - Carrasco". */
function chainOf(words: readonly string[]): readonly string[] | undefined {
  return chains.find((chain) => {
    const at = words.findIndex((_, index) => chain.every((word, step) => words[index + step] === word));
    return at >= 0 && words.slice(0, at).every((word) => MORE_KINDS.has(word) || SMALL.has(word));
  });
}

/**
 * Which brand's discount a place has when no address of the source is its
 * own: that of its chain, or of the business that moved. The answer is the brand's `everywhereKey`.
 */
export function brandEverywhere({ name, city }: { name: string | null; city?: string | null }): string | null {
  if (!name) return null;
  const words = nameWords(name);
  const business = moved.find((one) => one.city === city && opens(one.words, words) && (one.words.length > 1 || words.length === 1));
  const chain = chainOf(words)?.join(' ');
  return business?.key ?? (chain && !OTHER_BUSINESS.some(([other, town]) => town === city && keyOf(other) === chain) ? chain : null);
}

const movedBrands = new Set(moved.map(({ key }) => key));
/** The same keys, for a brand of the source; null for one whose discount holds only at its addresses. */
export function everywhereKey(brand: string): string | null {
  const words = nameWords(brand);
  const key = words.join(' ');
  return movedBrands.has(key) ? key : (chainOf(words)?.join(' ') ?? null);
}
