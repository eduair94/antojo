/**
 * One place searched by name on Google Maps, to find the phone of a catalog
 * branch the catalog's own Google Maps harvest never matched (that harvest
 * searches by kind of food around a point, 20 results per search, so it
 * misses places). Pure functions, used by scripts/contacts/google-phones.ts
 * and tested in tests/google-maps-search.test.ts.
 *
 * The answer is the JSON behind the Maps search box: `[[query, [item, ...]]]`
 * after a guard line, each place at `item[14]`. A search that Google answers
 * with one exact place puts it first in the list; a list of results starts
 * with a header item that has no place. Both are read the same way.
 */
import { cleanWebsite, distanceMeters, distinctiveWords, instagramHandle, nameFit, normalizePhone, type NameFit } from './contact-match';

export interface MapsPlace {
  name: string;
  lat: number;
  lng: number;
  /** International form, or null when Google Maps lists no phone (or one that is not Uruguayan). */
  phone: string | null;
  /** The place's own site; null for delivery apps and social pages. */
  website: string | null;
  instagram: string | null;
  category: string | null;
  placeId: string | null;
}

/** Thrown when the answer is not a search answer (a block page, an error): never read it as "no results". */
export class MapsSearchError extends Error {}

/** The search for `query` on a map centered on `point`; zoom 15 shows about 3 km around it. */
export function mapsSearchUrl(query: string, point: { lat: number; lng: number }, zoom = 15): string {
  const pb =
    `!4m12!1m3!1d3826.902183192154!2d${point.lng.toFixed(4)}!3d${point.lat.toFixed(4)}!2m3!1f0!2f0!3f0!3m2!1i600!2i800!4f${zoom.toFixed(1)}!7i20!8i0` +
    '!10b1!12m22!1m3!18b1!30b1!34e1!2m3!5m1!6e2!20e3!4b0!10b1!12b1!13b1!16b1!17m1!3e1!20m3!5e2!6b1!14b1!46m1!1b0' +
    '!96b1!19m4!2m3!1i360!2i120!4i8';
  return `https://www.google.com/search?${new URLSearchParams({ tbm: 'map', authuser: '0', hl: 'es', gl: 'uy', q: query, pb })}`;
}

function at(value: unknown, ...path: number[]): unknown {
  return path.reduce<unknown>((node, index) => (Array.isArray(node) ? node[index] : undefined), value);
}

const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null);

/** Google wraps some links as "/url?q=<the link>". */
function unwrapLink(raw: string | null): string | null {
  if (!raw) return null;
  const wrapped = /[?&]q=([^&]+)/.exec(raw.startsWith('/url?') ? raw : '');
  return wrapped ? decodeURIComponent(wrapped[1]) : raw;
}

/** Every place in a search answer, in Google's order. Throws MapsSearchError when the text is not an answer. */
export function parseMapsSearch(body: string): MapsPlace[] {
  let data: unknown;
  try {
    data = JSON.parse(body.slice(body.indexOf('\n') + 1));
  } catch {
    throw new MapsSearchError('The answer is not JSON');
  }
  if (!Array.isArray(at(data, 0))) throw new MapsSearchError('The answer has no result block');
  const items = at(data, 0, 1);
  if (!Array.isArray(items)) return [];
  return items.flatMap((item) => {
    const place = at(item, 14);
    const name = text(at(place, 11));
    const lat = at(place, 9, 2);
    const lng = at(place, 9, 3);
    if (!name || typeof lat !== 'number' || typeof lng !== 'number') return [];
    const link = unwrapLink(text(at(place, 7, 0)));
    const onInstagram = link ? /(^|\/\/|\.)instagram\.com\//i.test(link) : false;
    return [
      {
        name,
        lat,
        lng,
        phone: normalizePhone(text(at(place, 178, 0, 0)) ?? undefined),
        website: cleanWebsite(link ?? undefined),
        instagram: onInstagram ? instagramHandle(link!.split('?')[0]) : null,
        category: text(at(place, 13, 0)),
        placeId: text(at(place, 78)),
      },
    ];
  });
}

/**
 * How far apart a branch and a listing can be and still be one place. The
 * branch's point is the delivery app's and the listing's is the building, and
 * the better the names fit, the more of that gap is believable.
 */
export const MATCH_METERS = {
  /** The same words, at least BRAND_LETTERS letters of them (the catalog's own matcher uses this distance too). */
  same: 500,
  /** One name starts the other and they share at least BRAND_LETTERS letters ("McDonald's" in a shopping centre). */
  brand: 300,
  /** A short name ("Mila", "Pronto") or the words in another place ("Settebello", "Pizzetería Settebello"): next door only. */
  nextDoor: 120,
  /** The same building: the names only need to start alike (`startsAlike`). */
  door: 20,
  /** The listing's pin is the branch's own point: the app and Google Maps place them at one address. */
  samePoint: 1,
};

/**
 * Shorter than this, a name is too common to follow across blocks: 279 m
 * from "Fábrica - Burgers & Milas" there is a "Fábrica de Pastas", and 359 m
 * from "Pronto - Centro" the lender "Pronto!".
 */
const BRAND_LETTERS = 8;

/** The app names branches "Brand - Barrio"; names without that dash are all brand. */
const BRAND_DASH = /\s+-\s*|\s*-\s+/;

/** "La Campeona - Punta Carretas" → "La Campeona". */
export function brandOf(name: string): string {
  return name.split(BRAND_DASH)[0].trim();
}

/** A word found in the middle of another name says little when it is short: "Veggie Time" is not "Pizza Time". */
const INSIDE_LETTERS = 5;

function reach(fit: { fit: NameFit; words: string[] }): number {
  const letters = fit.words.join('').length;
  if (fit.fit === 'inside') return letters >= INSIDE_LETTERS ? MATCH_METERS.nextDoor : 0;
  if (letters < BRAND_LETTERS) return MATCH_METERS.nextDoor;
  return fit.fit === 'same' ? MATCH_METERS.same : MATCH_METERS.brand;
}

/** The longest start two names share, whole words on both sides and spaces aside: "mundomila" for "Mundo Mila Prado" and "MundoMila - Mob Garden". */
function sharedStart(a: string[], b: string[]): string {
  let [left, right, shared, i, j] = ['', '', '', 0, 0];
  while (left.startsWith(right) || right.startsWith(left)) {
    if (left === right) shared = left;
    if (left.length <= right.length && i < a.length) left += a[i++];
    else if (j < b.length) right += b[j++];
    else break;
  }
  return shared;
}

/**
 * The fit that is enough in the branch's own building: one name starts the
 * other ("KFC - Portones" and "KFC", three letters are enough there), or
 * both start with the same 5 letters or more of whole words ("Grido Cordón"
 * and "Grido helado", "Il Mondo Prado" and "Il Mondo della Pizza"; not "Don
 * Pepe" and "Don Juan").
 */
function startsAlike(branchName: string, placeName: string): boolean {
  const place = distinctiveWords(placeName);
  return [branchName, brandOf(branchName)].some((name) => {
    const words = distinctiveWords(name);
    const shared = sharedStart(words, place).length;
    const whole = shared === words.join('').length || shared === place.join('').length;
    return shared >= (whole ? 3 : 5);
  });
}

/**
 * How far a listing called `placeName` can be from the branch and still be
 * it; 0 when the names do not fit. The whole branch name is tried, and its
 * brand alone ("La Campeona - Punta Carretas" is "La Campeona Empanadas").
 * A listing that only shares the barrio is not the branch: "Chichone -
 * Lagomar" is not a place called "Lagomar". When the part before the dash
 * names no brand ("Empanadas - Pal' Fuego"), the name is what follows.
 */
export function matchReach(branchName: string, placeName: string): number {
  const brand = brandOf(branchName);
  const brandWords = distinctiveWords(brand);
  const whole = nameFit(branchName, placeName);
  const byWhole = whole && (whole.fit !== 'inside' || !brandWords.length || whole.words.some((word) => brandWords.includes(word))) ? reach(whole) : 0;
  const byBrand = brand === branchName ? null : nameFit(brand, placeName);
  return Math.max(byWhole, byBrand ? reach(byBrand) : 0, startsAlike(branchName, placeName) ? MATCH_METERS.door : 0);
}

export interface PlaceMatch {
  place: MapsPlace;
  meters: number;
  /**
   * `name`: the listing is called like the branch. `address`: it has another
   * name and stands on the branch's very point, as the kitchen a delivery
   * brand cooks in does ("Club Del Poke - Lagomar" at "Columbia Market"): the
   * phone is that place's, and pages say so.
   */
  by: 'name' | 'address';
}

/**
 * The place that is this branch, or null: the closest listing with the
 * branch's name. Google Maps often lists one business twice (the owner's
 * listing and an older one without details), so when the closest has no
 * phone, a listing of that name at the same door with one is taken instead;
 * never one further away, which is the brand's next branch. Without a
 * listing of that name, the place on the branch's own point.
 */
export function pickPlace(branch: { name: string; lat: number; lng: number }, places: MapsPlace[]): PlaceMatch | null {
  const near = places.map((place) => ({ place, meters: Math.round(distanceMeters(branch, place)) })).sort((a, b) => a.meters - b.meters);
  const named = near.filter(({ place, meters }) => {
    const limit = matchReach(branch.name, place.name);
    return limit > 0 && meters <= limit;
  });
  if (named.length) {
    const [closest] = named;
    const twin = closest.place.phone ? undefined : named.find(({ place }) => place.phone && distanceMeters(closest.place, place) <= MATCH_METERS.door);
    return { ...(twin ?? closest), by: 'name' };
  }
  const here = near.filter(({ meters }) => meters <= MATCH_METERS.samePoint);
  const match = here.find(({ place }) => place.phone) ?? here[0];
  return match ? { ...match, by: 'address' } : null;
}

/**
 * What to type in the search box for a branch, most specific first: the
 * whole name, then the brand alone around the same point.
 */
export function searchQueries(name: string): string[] {
  const whole = name.replace(new RegExp(BRAND_DASH, 'g'), ' ').replace(/\s+/g, ' ').trim();
  const brand = brandOf(name);
  return brand && brand !== whole && brand.replace(/[^\p{L}\p{N}]/gu, '').length >= 4 ? [whole, brand] : [whole];
}

/** The place's page on Google Maps, the same link the catalog keeps for its own places. */
export function mapsPlaceUrl(place: Pick<MapsPlace, 'name' | 'placeId'>): string | null {
  return place.placeId ? `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query: place.name, query_place_id: place.placeId })}` : null;
}
