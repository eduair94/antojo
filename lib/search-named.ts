import type { Place as EatingPlace, Zone } from './catalog';
import { branchLabel, chainOf, chainPath, type Chain } from './chains';
import { cityName } from './format';
import { nearestZone } from './insights';
import { mapHref } from './map';
import { OPEN_PATH, openHeading, openPath } from './open-kinds';
import { DEFAULT_ZONE, zoneLabel, zonePath, zoneSlug, type Place } from './location';
import { directoryHref, KINDS, kindPath, type KindInfo } from './places';
import { searchMeaning } from './search-meaning';
import { asksOpenNow } from './search-phrase';
import { IGNORED_WORDS, normalize } from './text';

/**
 * Searches that name a place and not a dish: "pocitos", "punta del este",
 * "heladerías", "la pasiva". The menus hold no such product, so they found
 * nothing ("pocitos" was corrected to "ojitos") or a stray dish of that name.
 * Each has its own page: these are the links to it. Pure, tested.
 */
export interface NamedLink {
  href: string;
  label: string;
}

/** Zones of one name in several cities ("Centro"): Montevideo's first, and no more than these. */
const MOST_ZONES = 3;

const plain = (word: string) => normalize(word).replace(/s$/, '');

/** The kind of place some words name: "heladerías", "casas de comida". */
function kindNamed(q: string): KindInfo | undefined {
  const word = plain(q);
  return KINDS.find(({ slug, label, one, heading, also }) => [slug.replaceAll('-', ' '), label, one, heading, also].some((name) => name && plain(name) === word));
}

function kindLinks(q: string, city: string): NamedLink[] {
  const info = kindNamed(q);
  // Montevideo has a page of every kind of place to eat; elsewhere, and for shops, the directory filters by it.
  const href = info && (city === DEFAULT_ZONE && !info.shop ? kindPath(city, info.kind) : directoryHref({ city, kind: info }));
  return info && href ? [{ href, label: `${info.heading ?? info.label} en ${cityName(city)}` }] : [];
}

function zoneLinks(q: string, zones: readonly Zone[]): NamedLink[] {
  const name = normalize(q);
  return zones
    .filter((zone) => normalize(zone.name) === name)
    .sort((a, b) => Number(b.city === DEFAULT_ZONE) - Number(a.city === DEFAULT_ZONE))
    .slice(0, MOST_ZONES)
    .flatMap((zone) => [
      { href: zonePath(zone), label: `Dónde comer en ${zoneLabel(zone)}` },
      { href: `/buscar?zona=${zoneSlug(zone)}`, label: `Cartas de ${zoneLabel(zone)}` },
    ]);
}

const chainLink = (chain: Chain): NamedLink => ({ href: chainPath(chain), label: `${chain.name}: precios y locales` });

/**
 * "Chivito la pasiva", "la pasiva chivito": a dish and the chain it is wanted
 * from, which no menu writes in a name. The chain's page has its prices. Null
 * when the words together are a dish, when the chain's name is food too
 * ("papas con mostaza") or when what goes with the chain is no food. `dishes`: how many dishes some words find.
 */
export function dishOfChain(q: string, dishes: (words: string) => number): NamedLink | null {
  const typed = q.trim().split(/\s+/);
  for (let at = 1; at < typed.length; at++) {
    const parts = [typed.slice(0, at).join(' '), typed.slice(at).join(' ')];
    for (const [name, rest] of [parts, [parts[1], parts[0]]]) {
      const chain = chainOf(name);
      if (!chain || chain.alsoFood || branchLabel(chain, name) !== null) continue;
      const food = normalize(rest).replace(/ (?:del?|en)(?: el| la)?$/, '');
      if (dishes(food) > 0 && dishes(normalize(q)) === 0) return chainLink(chain);
    }
  }
  return null;
}

/** "Cerca de mí" with no food: the map, which starts from where the visitor is. */
const NEAR_ME = /^(?:(?:comida|comer|lugares|locales|restaurantes) )?cerca(?: (?:de (?:mi|aca|aqui|casa|mi casa|mi ubicacion)|mio))?$/;

const nearLinks = (q: string): NamedLink[] => (NEAR_ME.test(normalize(q)) ? [{ href: mapHref({ lugares: true }), label: 'Lugares cerca tuyo, en el mapa' }] : []);

/**
 * Where "pizza abierta ahora", "panaderías abiertas hoy" or "abierto ahora"
 * are answered: no menu says it, the hours do. The food, on the map with only
 * the open places; then the list of what is open, or the map around `point`
 * when the visitor looks somewhere else. `q`: the search without those words, `isFood`: some dish has them.
 */
export function openNowLinks({ q, isFood, point }: { q?: string; isFood: boolean; point: { lat: number; lng: number } | null }): NamedLink[] {
  const kind = q ? kindNamed(q)?.kind : undefined;
  const at = point ? { ...point, located: true } : {};
  const path = openPath(kind);
  const listed = path !== OPEN_PATH;
  // "Sushi" is a kind of place with no list of its own, and a food: the map has it. A chain ("La Pasiva") is no food, its page is among the places.
  const food = q && isFood && !listed && !chainOf(q) && !asksOpenNow(q) ? q : null;
  return [
    ...(food ? [{ href: mapHref({ q: food, abierto: true, ...at }), label: `Lugares abiertos ahora con ${food.toLowerCase()}, en el mapa` }] : []),
    point
      ? { href: mapHref({ lugares: true, abierto: true, ...at }), label: 'Todo lo abierto ahora en esa zona, en el mapa' }
      : { href: path, label: `${kind && listed ? openHeading(kind) : 'Todo lo abierto ahora'} en Montevideo` },
  ];
}

/** The pages of the city, barrio, kind of place or chain a search names; empty when it names none. `city`: where the visitor is looking. */
export function namedLinks(q: string, zones: readonly Zone[], city: string): NamedLink[] {
  const chain = chainOf(q.trim());
  const itself = chain && branchLabel(chain, q.trim()) === null;
  return [...nearLinks(q), ...zoneLinks(q, zones), ...kindLinks(q, city), ...(itself ? [chainLink(chain)] : [])];
}

/** Dishes that say the name of a place in their own ("torta de durazno", "caramelo" for Melo): from here on, the word alone is food and the place needs "en" before it. */
const ALSO_FOOD = 10;

/** Words that make one name with the next: "café del" prado, "brazo de" mercedes. */
const JOINS_NAME = /(?:^| )(?:del?|la|las|el|los|y|con|a)$/;

/** The zone whose name ends these words, in `most` words at most: the longest name, Montevideo's first among those of one name, as in zoneLinks. */
function zoneAtEnd(words: readonly string[], zones: readonly Zone[], most = words.length): { zone: Zone; size: number } | undefined {
  return zones
    .flatMap((zone) => {
      const size = normalize(zone.name).split(' ').length;
      return size <= most && words.slice(-size).join(' ') === normalize(zone.name) ? [{ zone, size }] : [];
    })
    .sort((a, b) => b.size - a.size || Number(b.zone.city === DEFAULT_ZONE) - Number(a.zone.city === DEFAULT_ZONE))[0];
}

/**
 * What a search for what is open says besides that: `q`, a food or a kind of
 * place, and the `zone` typed when it names no food ("restaurantes abiertos
 * ahora en Pocitos", "abierto ahora pocitos"; typedZone splits it from a food).
 * `q`: the search without the words of the hours; null when it does not ask for them.
 */
export function openAsked(typed: string | undefined, q: string | undefined, zones: readonly Zone[]): { q?: string; zone?: Zone } | null {
  if (!typed || !asksOpenNow(typed)) return null;
  if (!q || asksOpenNow(q)) return {};
  const words = q.trim().split(/\s+/).map(normalize);
  const end = zoneAtEnd(words, zones);
  if (!end) return { q };
  const rest = words
    .slice(0, -end.size)
    .join(' ')
    .replace(/(?:^| )en(?: el| la)?$/, '');
  if (!rest) return { zone: end.zone };
  return kindNamed(rest) ? { q: rest, zone: end.zone } : { q };
}

/**
 * "Sushi pocitos", "milanesa en Punta del Este": the food and the zone typed
 * together, which no menu writes in a name. Null when the words are a dish
 * ("chivito prado"), when no zone ends them or when what is before it is no
 * food; "café del prado" is one name, so "de" and "del" keep the zone with
 * what they follow. `dishes`: how many dishes some words find.
 */
export function typedZone(q: string, zones: readonly Zone[], dishes: (words: string) => number): { q: string; zona: string } | null {
  const typed = q.trim().split(/\s+/);
  const plainWords = typed.map(normalize);
  const zone = zoneAtEnd(plainWords, zones, typed.length - 1);
  if (!zone) return null;
  const before = plainWords.slice(0, -zone.size).join(' ');
  const food = before.replace(/ en(?: el| la)?$/, '');
  const said = food !== before;
  if (!said && JOINS_NAME.test(before)) return null;
  if (!said && (dishes(plainWords.join(' ')) > 0 || dishes(normalize(zone.zone.name)) >= ALSO_FOOD)) return null;
  if (!food || (dishes(food) === 0 && !searchMeaning(food))) return null;
  return { q: typed.slice(0, food.split(' ').length).join(' '), zona: zoneSlug(zone.zone) };
}

/** The words that say something: "La Perla del Cabo" → perla, cabo. */
const namingWords = (text: string) =>
  normalize(text)
    .split(/[^a-z0-9]+/)
    .filter((word) => word && !IGNORED_WORDS.has(word))
    .map(plain);

/** "Pizzería", "Bar", "Panadería y confitería": what a place is, not what it is called. */
const KIND_WORDS = new Set(KINDS.flatMap(({ label, one, also }) => namingWords([label, one, also].join(' '))));

/**
 * Whether a search may be the name of a restaurant ("sui yuan", "mojito
 * resto"), which no menu has as a product: not when it is a dish, word for
 * word, nor only a kind of place. `dishes`: the names the search found.
 */
export function mayNamePlace(q: string, dishes: readonly string[]): boolean {
  const words = namingWords(q);
  if (words.every((word) => KIND_WORDS.has(word))) return false;
  const typed = words.join(' ');
  return !dishes.some((dish) => namingWords(dish).join(' ') === typed);
}

/**
 * The places a search names, the best match first and the visitor's city
 * before the rest: called exactly that, then those whose name starts with it
 * once what they are is left out ("Pizzería La Perla"), then, for two words or
 * more, those that have them all. Words that some dish has too ("tokyo", as in
 * its roll) only name a place called exactly that.
 */
export function placesNamed<P extends Pick<EatingPlace, 'name' | 'city'>>(q: string, places: readonly P[], dishes: readonly string[], city: string): P[] {
  const typed = namingWords(q);
  if (!mayNamePlace(q, dishes)) return [];
  const inDish = dishes.some((dish) => typed.every((word) => namingWords(dish).includes(word)));
  const rank = (place: P): number | null => {
    const words = namingWords(place.name);
    const from = words.findIndex((word) => !KIND_WORDS.has(word));
    const starts = [words, words.slice(from)].some((name) => typed.every((word, at) => name[at] === word));
    if (starts && words.length === typed.length) return 0;
    if (inDish) return null;
    if (starts && words.length - from === typed.length) return 0;
    if (starts) return 1;
    return typed.length > 1 && typed.every((word) => words.includes(word)) ? 2 : null;
  };
  return places
    .flatMap((place) => {
      const at = rank(place);
      return at === null ? [] : [{ place, at }];
    })
    .sort((a, b) => a.at - b.at || Number(b.place.city === city) - Number(a.place.city === city))
    .map(({ place }) => place);
}

/** Farther than this from every zone, a point is in no city the catalog knows. */
const CITY_KM = 30;

/** The city a search looks at: its zone's, or the one closest to the visitor's address. */
export function searchCity({ location, zoneId }: Pick<Place, 'location' | 'zoneId'>, zones: readonly Zone[]): string {
  if (zoneId) return zoneId.split('/')[0];
  const { lat, lng } = location;
  return (lat != null && lng != null && nearestZone({ lat, lng }, [...zones], CITY_KM)?.city) || DEFAULT_ZONE;
}

interface NothingFound {
  q?: string;
  place: Pick<Place, 'label' | 'delivery' | 'zoneId'>;
  filtered: boolean;
  listed: boolean;
  onlyFirst?: number;
}

/** What a search that shows nothing says: only that the words are nowhere here when no filter left them out and the menus list no line of them (`listed`: some do, as an extra or without a price). `onlyFirst`: the filters were checked on that many lines, not on all of them. */
export function nothingFound({ q, place, filtered, listed, onlyFirst }: NothingFound): string {
  // The delivery menus only: the places' own menus are listed apart, and may well have it.
  const where = `en las cartas para delivery ${place.zoneId ? `de ${place.label}` : place.delivery ? 'cerca de tu dirección' : place.label}`;
  if (filtered && onlyFirst) return `Entre los primeros ${onlyFirst} resultados${q ? ` de «${q}»` : ''} ${where} no hay nada con esos filtros.`;
  if (filtered) return q ? `Con esos filtros no hay nada de «${q}» ${where}.` : `No hay productos ${where} con esos filtros.`;
  if (!q) return `No hay productos ${where}.`;
  return listed ? `«${q}» aparece ${where}, pero no como un plato.` : `No encontramos «${q}» ${where}.`;
}
