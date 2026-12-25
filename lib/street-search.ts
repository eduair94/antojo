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
const CORNER = /\s+(?:y|e|esq\.?|esquina|casi)\s+|\s*\/\s*/iu;

/** Reads what was typed. `cities`: names that may close the line without a comma ("Sarandí 700 Salto"). */
export function streetQuery(typed: string, cities: readonly string[] = []): StreetQuery {
  let text = typed.replace(INSIDE, '$1').replace(/\s+/g, ' ').trim();
  let city: string | null = null;
  const comma = text.lastIndexOf(',');
  if (comma > 0) {
    city = text.slice(comma + 1).trim() || null;
    text = text.slice(0, comma).trim();
  } else {
    const plain = normalize(text);
    const named = cities.filter((name) => plain.endsWith(` ${normalize(name)}`)).sort((a, b) => b.length - a.length)[0];
    if (named) {
      city = named;
      text = text.split(' ').slice(0, -named.split(' ').length).join(' ');
    }
  }
  const door = Number(/\s(\d{1,5})$/.exec(text)?.[1]) || null;
  // "José Batlle y Ordóñez 2500" is a street: only a line without a door can be a corner.
  const sides = door ? [] : text.split(CORNER).filter(Boolean);
  const corner = sides.length === 2;
  return { street: corner ? sides.join(' esquina ') : text, city, door, corner };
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

/** True when the words are the same or one letter apart ("elauri", "Ellauri"); numbers and short words have to be equal ("8" is not "28"). */
function alike(a: string, b: string): boolean {
  if (a === b) return true;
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
  const named = rows.filter((row) => {
    if (!row.type || !kinds.includes(row.type)) return false;
    const known = words(row.type === 'ESQUINA' ? (row.address?.split(',')[0] ?? '') : (row.nomVia ?? ''));
    return asked.every((word) => known.some((other) => alike(word, other)));
  });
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
