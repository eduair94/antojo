import 'server-only';
import { inUruguay } from './addresses';

/**
 * Street search and reverse lookup for delivery addresses, through
 * OpenStreetMap's Nominatim. Called only from our own route (app/api/direcciones),
 * which caches answers, so the service sees one request per new query. Its
 * usage policy asks for an identifying User-Agent and at most one request per
 * second; typing does not search, only the visitor's "Buscar" does.
 */

const NOMINATIM = 'https://nominatim.openstreetmap.org';
const USER_AGENT = 'Antojo/1.0 (+https://antojo.cambio-uruguay.com)';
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

export async function searchPlaces(query: string): Promise<Place[]> {
  const rows = (await nominatim('/search', { q: query, countrycodes: 'uy', limit: '8', viewbox: MONTEVIDEO_VIEWBOX, bounded: '0' })) as NominatimRow[];
  return uniquePlaces((Array.isArray(rows) ? rows : []).map(toPlace))
    .slice(0, 6)
    .map((place) => withHouseNumber(place, query));
}

export async function placeAt(lat: number, lng: number): Promise<Place | null> {
  const row = (await nominatim('/reverse', { lat: lat.toFixed(5), lon: lng.toFixed(5), zoom: '18' })) as NominatimRow;
  return row && typeof row === 'object' ? toPlace(row) : null;
}
