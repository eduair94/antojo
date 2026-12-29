/**
 * Addresses as people in Uruguay write them, for the State's address service
 * (IDE Uruguay, direcciones.ide.uy: every street with its door numbers, free
 * and without a key). Pure: what to ask, and which of its answers are the
 * address asked for. Tested in tests/street-search.test.ts; the calls are in
 * lib/geocode.ts.
 *
 * Why not OpenStreetMap alone: it has few door numbers here, so on 2026-12-25
 * "8 de octubre 2700" offered Colonia and Salto but not Montevideo, "gral
 * flores 3200" only Carmelo, and a corner or "apto 302" found nothing.
 */
import { inUruguay } from './addresses';
import type { Zone } from './catalog';
import type { Place } from './geocode';
import { normalize } from './text';

export const DEFAULT_CITY = 'Montevideo';

export interface StreetQuery {
  /** Street and number, or a corner as the service writes it ("ellauri esquina 21 de setiembre"). */
  street: string;
  /** The city the visitor wrote, or null. */
  city: string | null;
  /** Door number, or null. */
  door: number | null;
  /** Two streets that cross. */
  corner: boolean;
}

/** "1100 apto 302", "1100, ap. 3 B", "1100 piso 2": what comes after the door is for the courier, no map knows it. */
const INSIDE = /(\d{1,5})\s*,?\s*(?:apto|apt|ap|apartamento|dpto|piso|unidad|oficina|of|casa|torre|block|bis)\b\.?\s*(?:n[°º]?\s*)?[a-z0-9]{0,4}\b/giu;
/** "Rivera 2010/302": the flat again. Three digits or more, so "Calle 20 / 27" stays a corner. */
const SLASH_FLAT = /(\d{3,5})\s*\/\s*\d{1,4}\b/gu;
/** "2700" however it is announced: "nro 2700", "N° 2700", "#2700". */
const NUMBER_WORD = /(?:\b(?:nro|num|numero|número|n)\b\.?|n[°º]|#)\s*(?=\d)/giu;
/** "4500 esquina Comercio", "1100 entre A y B": the door already says where. */
const AFTER_DOOR = /(\s\d{3,5})\s+(?:esq|esquina|casi|entre|y)\b.*$/iu;
/** "e" joins two streets only before the sound of an i ("Rivera e Ibicuy"): anywhere else it is an initial ("José E Rodó"). */
const CORNER = /\s+(?:y|e(?=\s+h?i)|esq\.?|esquina|casi)\s+|\s*\/\s*/iu;
/** The number that closes the line, unless it is a street of its own ("Calle 20 y 27"). */
const DOOR = /(?<!\/|\s(?:y|esq\.?|esquina|casi))\s(\d{1,5})$/iu;
/** Streets with an "y" of their own; it is hidden while the corner is looked for. */
const OWN_Y = /\b(treinta|batlle|ram[oó]n|herrera)\s+y\s+(?=(?:tres|ord[oó][nñ]ez|cajal|obes)\b)/giu;
const HIDDEN_Y = '$1 \u0000 ';

/** Short forms the service misreads ("Br Artigas" gave only Colonia). */
const SPELLED = /^(?:br|bv|bvar|blvr|bulev)\b\.?\s*/iu;

/** In a corner the kind of street adds nothing and slows the service down. */
const AVENUE = /^(?:av|avda|avenida|br|bv|bvar|blvr|bulevar)\b\.?\s+/iu;

function sidesOf(text: string): string[] {
  return text
    .replace(OWN_Y, HIDDEN_Y)
    .split(CORNER)
    .map((side) => side.replaceAll('\u0000', 'y').trim().replace(AVENUE, ''))
    .filter(Boolean);
}

/**
 * The city that closes the line without a comma. Cities are also streets
 * ("Soca y Rivera", "Bulevar Artigas"), so only after a whole address: a
 * door ("Sarandí 700 Salto") or two streets.
 */
function closingCity(text: string, cities: readonly string[]): { city: string; rest: string } | null {
  const plain = normalize(text);
  const city = cities.filter((name) => plain.endsWith(` ${normalize(name)}`)).sort((a, b) => b.length - a.length)[0];
  if (!city) return null;
  const rest = text.split(' ').slice(0, -city.split(' ').length).join(' ');
  return DOOR.test(rest) || sidesOf(rest).length === 2 ? { city, rest } : null;
}

/** Reads what was typed. `cities`: names that may close the line without a comma ("Sarandí 700 Salto"). */
export function streetQuery(typed: string, cities: readonly string[] = []): StreetQuery {
  // A browser that fills the address in adds the country.
  let text = typed
    .replace(/,\s*uruguay\s*$/iu, '')
    .replace(NUMBER_WORD, '')
    .replace(SLASH_FLAT, '$1')
    .replace(INSIDE, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(SPELLED, 'Bulevar ');
  let city: string | null = null;
  const comma = text.lastIndexOf(',');
  if (comma > 0) {
    city = text.slice(comma + 1).trim() || null;
    text = text.slice(0, comma).trim();
  } else {
    const closing = closingCity(text, cities);
    if (closing) ({ city, rest: text } = closing);
  }
  text = text.replace(AFTER_DOOR, '$1');
  const door = Number(DOOR.exec(text)?.[1]) || null;
  // "José Batlle y Ordóñez 2500" is a street: only a line without a door can be a corner.
  const sides = door ? [] : sidesOf(text);
  const corner = sides.length === 2;
  // Asked like this the service takes about 1 s; "18 de julio esquina rio branco" and "av. rivera esquina arocena" took 26 s (2026-12-25).
  if (corner && /^\d/.test(sides[0])) sides.reverse();
  return { street: corner ? sides.join(' esquina ') : text, city, door, corner };
}

/**
 * The ways to read the line, likeliest first. A corner that ends in a city's
 * name is first a street of Montevideo ("Soca y Fructuoso Rivera"), then a
 * corner of that city ("Artigas y Lavalleja Salto").
 */
export function streetReadings(typed: string, cities: readonly string[] = []): StreetQuery[] {
  const read = streetQuery(typed, cities);
  return read.corner && read.city && !typed.includes(',') ? [streetQuery(typed), read] : [read];
}

/** An answer of the service (`direcUnica`, `reverse`); the fields read here. */
export interface StreetRow {
  type?: string;
  /** "JOSE ELLAURI ESQ 21 DE SETIEMBRE, MONTEVIDEO, MONTEVIDEO". */
  address?: string;
  nomVia?: string;
  localidad?: string;
  departamento?: string;
  portalNumber?: number;
  lat?: number;
  lng?: number;
}

/** Short forms people write, and words that do not tell a street from another. */
const FULL: Record<string, string> = {
  gral: 'general',
  av: 'avenida',
  avda: 'avenida',
  bv: 'bulevar',
  bvar: 'bulevar',
  blvr: 'bulevar',
  cno: 'camino',
  dr: 'doctor',
  pte: 'presidente',
  cnel: 'coronel',
};
const FILLER = new Set(['avenida', 'bulevar', 'camino', 'calle', 'general', 'doctor', 'presidente', 'coronel', 'esquina', 'esq', 'de', 'del', 'la', 'las', 'el', 'los', 'y']);

function words(text: string): string[] {
  const all = normalize(text)
    .split(/[^a-z0-9ñ]+/)
    .filter(Boolean)
    .map((word) => FULL[word] ?? word);
  const telling = all.filter((word) => !FILLER.has(word));
  return telling.length > 0 ? telling : all;
}

/** True when the words are the same or one letter apart ("elauri", "Ellauri"), or the one typed is an initial ("A." for "Alberto"); numbers and short words have to be equal ("8" is not "28"). */
function alike(a: string, b: string): boolean {
  if (a === b) return true;
  if (/^[a-zñ]$/.test(a)) return b.startsWith(a);
  if (/\d/.test(a + b) || a.length < 5 || Math.abs(a.length - b.length) > 1) return false;
  let start = 0;
  while (start < a.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < Math.min(a.length, b.length) - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  return Math.max(a.length, b.length) - start - end <= 1;
}

/** A block has about a hundred numbers: a door further than that is another place, usually another city's shorter street. */
const DOOR_REACH = 100;

const LOWER = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'esq']);
/** "AVENIDA 8 DE OCTUBRE" → "Avenida 8 de Octubre". */
function titled(text: string): string {
  return text
    .toLowerCase()
    .split(' ')
    .map((word, index) => (index > 0 && LOWER.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(' ');
}

/** The row as a place to show and save; null without a street or a point in Uruguay. `door` is what the visitor typed. */
export function rowPlace(row: StreetRow, door: number | null = null): Place | null {
  const { lat, lng, nomVia } = row;
  if (!nomVia || lat == null || lng == null || !inUruguay(lat, lng)) return null;
  const corner = row.type === 'ESQUINA' ? row.address?.split(',')[0] : undefined;
  const near = door != null && row.portalNumber ? Math.abs(row.portalNumber - door) <= DOOR_REACH : false;
  const number = near ? door : row.portalNumber || null;
  const line = corner ? titled(corner).replace(' esq ', ' esq. ') : [titled(nomVia), number].filter(Boolean).join(' ');
  const area = [...new Set([row.localidad, row.departamento].filter((part): part is string => Boolean(part)).map(titled))].join(', ') || undefined;
  return { line, area, lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
}

const MAX_PLACES = 5;

/**
 * The answers that are the address asked for, in the service's order (it
 * pads its list with look-alikes: "28 de Octubre" for "8 de Octubre"). With a
 * door, a street whose numbers do not get there is left out, unless there is
 * nothing better: then the best one shows with the number it does have.
 */
export function matchingPlaces(rows: readonly StreetRow[], query: StreetQuery): Place[] {
  const asked = words(query.door ? query.street.replace(/\s\d{1,5}$/, '') : query.street);
  const kinds = query.door ? ['CALLEyPORTAL'] : ['ESQUINA', 'CALLE'];
  const candidates = rows.filter((row) => row.type && kinds.includes(row.type));
  /** How many of the words are in the row's street, or in either street of its corner. */
  const found = (row: StreetRow, wanted: string[]) => {
    const known = words(row.type === 'ESQUINA' ? (row.address?.split(',')[0] ?? '') : (row.nomVia ?? ''));
    return wanted.filter((word) => known.some((other) => alike(word, other))).length;
  };
  let named = candidates.filter((row) => found(row, asked) === asked.length);
  // The service only answers corners that exist, also by a street's old name: "Yaguarón y Maldonado" is Aquiles Lanza y Maldonado.
  // A street known only in part is another one: "Lavalleja Salto" is not Lavalleja.
  if (named.length === 0 && query.corner) {
    const [first, second] = query.street.split(' esquina ').map(words);
    const oldName = (row: StreetRow, known: string[], unknown: string[]) => found(row, known) === known.length && found(row, unknown) === 0;
    named = candidates.filter((row) => row.type === 'ESQUINA' && (oldName(row, first, second) || oldName(row, second, first)));
  }
  const exact = query.door ? named.filter((row) => Math.abs((row.portalNumber ?? 0) - query.door!) <= DOOR_REACH) : named;
  const seen = new Set<string>();
  const places: Place[] = [];
  for (const row of exact.length > 0 ? exact : named.slice(0, 1)) {
    const place = rowPlace(row, query.door);
    const key = `${place?.line}|${place?.area}`;
    if (!place || seen.has(key)) continue;
    seen.add(key);
    places.push(place);
  }
  return places.slice(0, MAX_PLACES);
}

/** A zone as far as finding it in a line goes. */
export type NamedArea = Pick<Zone, 'name' | 'kind' | 'city' | 'lat' | 'lng'>;

/** What comes right before the name of a street, not of an area: "esquina Rivera", "entre Soca y Artigas", "Av. Italia". */
const OF_A_STREET = / (?:y|e|esq\.?|esquina|casi|entre|calle|ruta|av\.?|avda\.?|avenida|bv\.?|bvar\.?|bulevar|camino|cno\.?|general|gral\.?)$/;

/**
 * The barrio, town or city a line names, for an address no service knows
 * ("Manzana 15 solar 3 Solymar"): the map to mark it on opens there. Barrios
 * and cities are also streets ("Canelones 1234"), so only what follows a comma
 * counts, or what closes a line that says something before it. A barrio wins
 * over its city, the longer name ("Lomas de Solymar") over the shorter, and
 * Montevideo's over another city's of the same name. "Ejido y Canelones" is a
 * corner of Montevideo: a city that closes the line counts only after a whole
 * address (closingCity), and no name does right after a word of a street.
 */
export function areaNamed<T extends NamedArea>(typed: string, areas: readonly T[]): T | null {
  const [first, ...rest] = typed.replace(/,\s*uruguay\s*$/iu, '').split(',');
  const follows = (part: string, name: string, closing: boolean) => {
    const line = ` ${normalize(part)} `;
    const at = line.lastIndexOf(` ${name} `);
    return at >= 0 && (!closing || (at > 0 && at + name.length + 2 === line.length)) && !OF_A_STREET.test(line.slice(0, at));
  };
  const names = (area: NamedArea) => {
    const name = normalize(area.name);
    if (rest.length > 0) return rest.some((part) => follows(part, name, false));
    return follows(first, name, true) && (area.kind !== 'city' || closingCity(first.trim(), [area.name]) !== null);
  };
  const named = areas.filter(names);
  const cities = new Set(named.filter((area) => area.kind === 'city').map((area) => area.city));
  const fit = (area: NamedArea) => [area.kind === 'city' ? 0 : 1, area.name.length, cities.has(area.city) ? 1 : 0, area.city === normalize(DEFAULT_CITY) ? 1 : 0];
  return (
    named.sort((a, b) => {
      const [left, right] = [fit(a), fit(b)];
      const at = left.findIndex((value, index) => value !== right[index]);
      return at < 0 ? 0 : right[at] - left[at];
    })[0] ?? null
  );
}

/** True when the place is in the city written, or in Montevideo when none was. */
export function inCityAsked(place: Place, query: StreetQuery): boolean {
  return normalize(place.area ?? '').includes(normalize(query.city ?? DEFAULT_CITY));
}
