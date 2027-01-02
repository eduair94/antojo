/**
 * Matching catalog branches to OpenStreetMap places and cleaning the contact
 * details found there. Pure functions, used by scripts/contacts/osm-contacts.ts
 * and tested in tests/contacts.test.ts.
 */

/** Undoes UTF-8 text that was read as Latin-1 once ("RotiserÃ­a" → "Rotisería"). */
export function fixMojibake(text: string): string {
  if (!/[ÃÂ][\u0080-ÿ]/.test(text)) return text;
  try {
    const bytes = Uint8Array.from([...text].map((char) => char.charCodeAt(0) & 0xff));
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return decoded;
  } catch {
    return text;
  }
}

/** Words that say what kind of place it is, not which one. */
const GENERIC = new Set([
  'restaurante',
  'restaurant',
  'resto',
  'bar',
  'cafe',
  'cafeteria',
  'parrilla',
  'parrillada',
  'pizzeria',
  'pizza',
  'pizzas',
  'chiviteria',
  'empanadas',
  'pastas',
  'rotiseria',
  'panaderia',
  'confiteria',
  'heladeria',
  'sushi',
  'burger',
  'burgers',
  'de',
  'del',
  'la',
  'el',
  'los',
  'las',
  'y',
  'and',
  'the',
]);

/** Letters that Unicode does not split into a base letter and an accent ("Grøt" is searched as "Grot"). */
const WHOLE_LETTERS: Record<string, string> = { ø: 'o', æ: 'ae', œ: 'oe', ß: 'ss', ł: 'l', đ: 'd' };

/** Names already read: matching compares each one with its many neighbours. Emptied when full. */
const readNames = new Map<string, string[]>();
const MAX_READ_NAMES = 30_000;

/** Lowercase words without accents or punctuation; "McDonald's" → ["mcdonalds"]. */
export function nameWords(name: string): string[] {
  let words = readNames.get(name);
  if (!words) {
    if (readNames.size >= MAX_READ_NAMES) readNames.clear();
    words = wordsOf(name);
    readNames.set(name, words);
  }
  return [...words];
}

function wordsOf(name: string): string[] {
  return fixMojibake(name)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[øæœßłđ]/g, (letter) => WHOLE_LETTERS[letter])
    .replace(/['’`´]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** The words that say which place it is: no kinds of place, no articles, no single letters. */
export function distinctiveWords(name: string): string[] {
  return nameWords(name).filter((word) => !GENERIC.has(word) && word.length > 1);
}

/**
 * `same`: the same words. `prefix`: the shorter name is the start of the
 * longer one. `inside`: its words are all in the longer one, elsewhere or in
 * another order ("Settebello" in "Pizzetería Settebello").
 */
export type NameFit = 'same' | 'prefix' | 'inside';

/**
 * How two names fit, word by word, or null when they do not. Words that only
 * say the kind of place are ignored, and the shorter name needs at least 4
 * letters, so "Bar" alone never fits. `words` are the shorter name's: the
 * ones both share. Names that differ only in their spaces are the same name
 * ("Pide House", "PideHouse").
 */
export function nameFit(a: string, b: string): { fit: NameFit; words: string[] } | null {
  const glued = nameWords(a).join('');
  if (glued.length >= 4 && glued === nameWords(b).join('')) return { fit: 'same', words: [glued] };
  const left = distinctiveWords(a);
  const right = distinctiveWords(b);
  if (!left.length || !right.length) return null;
  const [shorter, longer] = left.length <= right.length ? [left, right] : [right, left];
  if (shorter.join('').length < 4 || !shorter.every((word) => longer.includes(word))) return null;
  if (shorter.length === longer.length) return { fit: 'same', words: shorter };
  return { fit: shorter.every((word, index) => longer[index] === word) ? 'prefix' : 'inside', words: shorter };
}

/**
 * True when two names are the same place. Branch names put the brand first
 * and the location after ("McDonald's Boulevard Y Palmar", "Fellini Pocitos"),
 * so the shorter name must be the same words or the start of the longer one:
 * "Fellini" ~ "Fellini Pocitos", but "Palmar" (a place on the map) is not
 * "McDonald's Boulevard Y Palmar" and "Mercado Ferrando" is not "Ola Poke
 * Mercado Ferrando".
 */
export function namesMatch(a: string, b: string): boolean {
  const fit = nameFit(a, b);
  return fit !== null && fit.fit !== 'inside';
}

export function distanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/**
 * A Uruguayan phone in international form, or null. Landlines are 8 digits
 * (2xxx xxxx Montevideo, 4xxx xxxx interior), mobiles 9 (09x xxx xxx).
 * OSM often holds several numbers separated by ";": the first valid one wins.
 */
export function normalizePhone(raw: string | undefined): string | null {
  if (!raw) return null;
  for (const part of raw.split(/[;,/]|\s{2,}/)) {
    let digits = part.replace(/[^\d+]/g, '');
    if (digits.startsWith('+598')) digits = digits.slice(4);
    else if (digits.startsWith('00598')) digits = digits.slice(5);
    else if (digits.startsWith('598') && digits.length >= 11) digits = digits.slice(3);
    digits = digits.replace(/\D/g, '');
    if (/^09\d{7}$/.test(digits)) return `+598${digits.slice(1)}`;
    if (/^9\d{7}$/.test(digits)) return `+598${digits}`;
    if (/^[24]\d{7}$/.test(digits)) return `+598${digits}`;
  }
  return null;
}

/** "+59899123456" → "099 123 456"; "+59824001234" → "2400 1234". */
export function formatPhone(international: string): string {
  const local = international.replace(/^\+598/, '');
  if (local.length === 8 && local.startsWith('9')) return `0${local.slice(0, 2)} ${local.slice(2, 5)} ${local.slice(5)}`;
  return `${local.slice(0, 4)} ${local.slice(4)}`;
}

export function isMobile(international: string): boolean {
  return /^\+5989\d{7}$/.test(international);
}

/**
 * Hosts that are delivery apps, social networks, link pages or a search
 * redirect, not the place's own site. 10f.org is a shop that five unrelated
 * places have as their website on Google Maps (2026-12-25).
 */
const NOT_OWN_SITE = /(^|\.)(pedidosya|rappi|ubereats|facebook|fb|instagram|whatsapp|linktr|wa)\.(com|ee|me)(\.[a-z]{2})?$|^(www\.)?google\.com$|(^|\.)10f\.org$/i;

/** The place's own website as an https URL, or null. */
export function cleanWebsite(raw: string | undefined): string | null {
  if (!raw) return null;
  const first = raw.split(/[;\s]/).find(Boolean);
  if (!first) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(first) ? first : `https://${first}`);
    if (!/\./.test(url.hostname) || NOT_OWN_SITE.test(url.hostname)) return null;
    url.protocol = 'https:';
    return url.toString().replace(/\/$/, '');
  } catch {
    return null;
  }
}

/** An Instagram handle from a URL, "@handle" or "handle". */
export function instagramHandle(raw: string | undefined): string | null {
  if (!raw) return null;
  const match = raw.trim().match(/(?:instagram\.com\/)?@?([A-Za-z0-9._]{2,30})\/?(?:\?.*)?$/);
  const handle = match?.[1];
  return handle && !['p', 'explore', 'reel'].includes(handle) ? handle.toLowerCase() : null;
}

/** Brands that sell only through delivery apps, from data/app-only.json. */
export interface AppOnlyBrand {
  brand: string;
  /** Words that identify the brand in a branch name. */
  match: string[];
}

export function appOnlyBrand(name: string, brands: AppOnlyBrand[]): AppOnlyBrand | null {
  const words = new Set(nameWords(name));
  return brands.find((brand) => brand.match.some((word) => nameWords(word).every((part) => words.has(part)))) ?? null;
}
