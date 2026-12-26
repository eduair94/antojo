import 'server-only';
import { inUruguay } from './addresses';
import { distanceMeters } from './contact-match';
import { USER_AGENT } from './site';
import { DEFAULT_CITY, inCityAsked, matchingPlaces, rowPlace, streetReadings, type StreetQuery, type StreetRow } from './street-search';

/**
 * Street search and reverse lookup for delivery addresses: the State's
 * address service first (IDE Uruguay, with door numbers; lib/street-search.ts
 * reads its answers), OpenStreetMap's Nominatim for what it does not know
 * (the name of a barrio) or when it does not answer. Called only from our own
 * route (app/api/direcciones), which caches answers, so the services see one
 * request per new query. Nominatim's usage policy asks for an identifying
 * User-Agent and at most one request per second; typing does not search, only
 * the visitor's "Buscar" does.
 */

const IDE = 'https://direcciones.ide.uy/api/v1/geocode';

const NOMINATIM = 'https://nominatim.openstreetmap.org';
const WEEK = 604_800;
/**
 * Ranks Montevideo and the Costa first without excluding the rest of the country:
 * "Rivera 2010" is Avenida General Rivera, not the city of Rivera.
 */
const MONTEVIDEO_VIEWBOX = '-56.45,-34.70,-55.90,-34.96';

export interface Place {
  line: string;
  area?: string;
  lat: number;
  lng: number;
}

interface NominatimRow {
  lat?: string;
  lon?: string;
  name?: string;
  display_name?: string;
  address?: Record<string, string | undefined>;
}

/** "Bulevar Artigas 1454" and "Tres Cruces, Montevideo" from a Nominatim row; null outside Uruguay. */
export function toPlace(row: NominatimRow): Place | null {
  const lat = Number(row.lat);
  const lng = Number(row.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !inUruguay(lat, lng)) return null;
  const address = row.address ?? {};
  // The box around Uruguay also holds Buenos Aires: trust the country when the answer has one.
  if (address.country_code && address.country_code !== 'uy') return null;
  const street = address.road ?? address.pedestrian ?? address.footway ?? address.residential;
  const line = street ? [street, address.house_number].filter(Boolean).join(' ') : (row.name || row.display_name?.split(',')[0] || '').trim();
  if (!line) return null;
  const barrio = address.suburb ?? address.neighbourhood ?? address.quarter ?? address.city_district;
  const city = address.city ?? address.town ?? address.village ?? address.municipality ?? address.state;
  const area = [barrio, city].filter((part, index, parts) => part && parts.indexOf(part) === index).join(', ') || undefined;
  return { line, area, lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
}

/** Distinct places: Nominatim often returns the same street twice (way and node). */
export function uniquePlaces(places: Array<Place | null>): Place[] {
  const seen = new Set<string>();
  const result: Place[] = [];
  for (const place of places) {
    if (!place) continue;
    const key = `${place.line}|${place.area ?? ''}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(place);
  }
  return result;
}

/**
 * OpenStreetMap rarely has door numbers in Uruguay, so a search for
 * "Rivera 2000" returns the street's segment. Keep the number the visitor
 * typed on the line they will see; the point stays the segment's.
 */
export function withHouseNumber(place: Place, query: string): Place {
  // Only a number at the end is the door: "18 de Julio" and "8 de Octubre" are streets.
  const number = query.trim().match(/\s(\d{1,5})$/)?.[1];
  if (!number || /\s\d{1,5}$/.test(place.line)) return place;
  return { ...place, line: `${place.line} ${number}` };
}

async function nominatim(path: string, params: Record<string, string>): Promise<unknown> {
  const url = `${NOMINATIM}${path}?${new URLSearchParams({ format: 'jsonv2', addressdetails: '1', 'accept-language': 'es', ...params })}`;
  const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, next: { revalidate: WEEK }, signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`Nominatim ${response.status}`);
  return response.json();
}

const IDE_TIMEOUT = 5000;
/** Corners take the State's service 3 to 7 s (2026-12-25); a door, 1 to 2 s. */
const CORNER_TIMEOUT = 12_000;

async function ide(path: string, params: Record<string, string>, timeout = IDE_TIMEOUT): Promise<StreetRow[]> {
  const response = await fetch(`${IDE}${path}?${new URLSearchParams(params)}`, {
    headers: { 'User-Agent': USER_AGENT },
    next: { revalidate: WEEK },
    signal: AbortSignal.timeout(timeout),
  });
  if (!response.ok) throw new Error(`IDE ${response.status}`);
  const rows: unknown = await response.json();
  return Array.isArray(rows) ? (rows as StreetRow[]) : [];
}

/** What a search found, and whether every service it asked answered: a partial answer must not be kept for a week. */
export interface PlaceSearch {
  places: Place[];
  complete: boolean;
}

/** One request's rows; null when it failed, so the others can still help. */
async function asked<T>(service: string, search: Promise<T[]>): Promise<T[] | null> {
  try {
    return await search;
  } catch (error) {
    console.error(`[direcciones] ${service}:`, error instanceof Error ? error.message : error);
    return null;
  }
}

function together(answers: readonly PlaceSearch[]): PlaceSearch {
  return { places: uniquePlaces(answers.flatMap(({ places }) => places)).slice(0, 6), complete: answers.every(({ complete }) => complete) };
}

/** The State's service; nothing when it knows no such street. */
async function officialPlaces(query: StreetQuery): Promise<PlaceSearch> {
  const ask = (q: string) => asked('IDE', ide('/direcUnica', { q, limit: '8' }, query.corner ? CORNER_TIMEOUT : IDE_TIMEOUT));
  // Read together: a street whose numbers do not get to the door only counts when no other does.
  const read = (answers: Array<StreetRow[] | null>): PlaceSearch => ({
    places: matchingPlaces(
      answers.flatMap((rows) => rows ?? []),
      query,
    ),
    complete: !answers.includes(null),
  });
  if (query.city) return read([await ask(`${query.street}, ${query.city}`)]);
  // Without a city, Montevideo comes first and the rest of the country after it.
  const [capital, country] = [ask(`${query.street}, ${DEFAULT_CITY}`), ask(query.street)];
  const first = read([await capital]);
  // A corner found is the corner: the slow search of the whole country adds nothing.
  if (query.corner && first.places.length > 0) return first;
  return read([await capital, await country]);
}

async function openStreetMap(query: string): Promise<PlaceSearch> {
  const places = await asked('Nominatim', mapPlaces(query));
  return { places: places ?? [], complete: places != null };
}

async function mapPlaces(query: string): Promise<Place[]> {
  const rows = (await nominatim('/search', { q: query, countrycodes: 'uy', limit: '8', viewbox: MONTEVIDEO_VIEWBOX, bounded: '0' })) as NominatimRow[];
  return uniquePlaces((Array.isArray(rows) ? rows : []).map(toPlace))
    .slice(0, 6)
    .map((place) => withHouseNumber(place, query));
}

/** `cities`: names of cities, so one at the end of the line is read as such. Throws when a service did not answer and nothing sure was found. */
export async function searchPlaces(query: string, cities: readonly string[] = []): Promise<PlaceSearch> {
  const readings = streetReadings(query, cities);
  const [read] = readings;
  let found: PlaceSearch;
  if (!read.door && !read.corner) {
    // A bare name is a barrio before it is a street: "Pocitos" is also a street of Punta del Este.
    found = together(await Promise.all([openStreetMap(query), officialPlaces(read)]));
  } else {
    const official = await Promise.all(readings.map(officialPlaces));
    found = official.find(({ places }) => places.length > 0) ?? together(official);
    if (found.places.length === 0) {
      const map = await openStreetMap(query);
      // It knows no corners: for one that does not exist it answers some street anywhere.
      found = together([found, read.corner ? { ...map, places: map.places.filter((place) => readings.some((reading) => inCityAsked(place, reading))) } : map]);
    }
    // Without the State's answer, the same street of another town would look like the only one there is.
    if (!found.complete) found.places = found.places.filter((place) => readings.some((reading) => inCityAsked(place, reading)));
  }
  if (found.places.length === 0 && !found.complete) throw new Error('An address service did not answer');
  return found;
}

/** Further than this, the nearest door the State knows is not where the visitor is. */
const DOOR_METERS = 150;

export async function placeAt(lat: number, lng: number): Promise<Place | null> {
  try {
    const [row] = await ide('/reverse', { latitud: lat.toFixed(5), longitud: lng.toFixed(5), limit: '1' });
    const place = row ? rowPlace(row) : null;
    if (place && distanceMeters(place, { lat, lng }) <= DOOR_METERS) return place;
  } catch (error) {
    console.error('[direcciones] IDE:', error instanceof Error ? error.message : error);
  }
  const row = (await nominatim('/reverse', { lat: lat.toFixed(5), lon: lng.toFixed(5), zoom: '18' })) as NominatimRow;
  return row && typeof row === 'object' ? toPlace(row) : null;
}
