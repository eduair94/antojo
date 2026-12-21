import 'server-only';
import { cache } from 'react';
import { zones, type Location, type Zone } from './catalog';
import { DELIVERY_RADIUS_KM } from './addresses';
import { cityName } from './format';

/** Where a search with no place looks: picking it is the same as picking nothing, so it never gets a removable chip. */
export const DEFAULT_ZONE = 'montevideo';

/** Every zone the catalog knows (cities and Montevideo barrios), fetched once per request. */
export const allZones = cache(async (): Promise<Zone[]> => {
  try {
    return (await zones()).items;
  } catch {
    return [];
  }
});

/**
 * Short slug used in URLs: the city slug for a city, "pocitos" for a
 * Montevideo barrio, "el-pinar-ciudad-de-la-costa" elsewhere (names such
 * as "centro" repeat across cities).
 */
export function zoneSlug(zone: Zone): string {
  if (!zone.id.includes('/')) return zone.id;
  const name = zone.id.split('/').pop()!;
  return zone.city === 'montevideo' ? name : `${name}-${zone.city}`;
}

export async function zoneBySlug(slug: string): Promise<Zone | undefined> {
  const list = await allZones();
  return list.find((zone) => zone.id === slug) ?? list.find((zone) => zoneSlug(zone) === slug);
}

export function zoneLabel(zone: Zone): string {
  return zone.kind === 'city' ? zone.name : `${zone.name}, ${cityName(zone.city)}`;
}

export interface Place {
  location: Location;
  /** Human label: "Pocitos, Montevideo", "Montevideo", "cerca tuyo". */
  label: string;
  /** True when distances are meaningful (a point or a barrio). */
  hasPoint: boolean;
  zoneId?: string;
  /** The point is the visitor's delivery address (?envio=1). */
  delivery?: boolean;
}

const RADII = new Set([1, 2, 3, 5, 10]);

/** Reads ?zona=, ?lat=&lng= (?envio=1 when it is a delivery address) and ?radio= into a catalog location. Unknown values fall back to Montevideo. */
export async function placeFromParams(params: Record<string, string | string[] | undefined>): Promise<Place> {
  const one = (key: string) => {
    const value = params[key];
    return Array.isArray(value) ? value[0] : value;
  };
  const radius = Number(one('radio'));
  const radiusKm = RADII.has(radius) ? radius : undefined;

  // A chosen zone beats a point: the search form keeps lat/lng and adds zona only when one is picked.
  const zoneParam = one('zona');
  if (zoneParam) {
    const zone = await zoneBySlug(zoneParam);
    if (zone) {
      if (zone.kind === 'city' && !radiusKm) return { location: { city: zone.city }, label: zone.name, hasPoint: false, zoneId: zone.id };
      return { location: { zone: zone.id, radiusKm: radiusKm ?? 2 }, label: zoneLabel(zone), hasPoint: true, zoneId: zone.id };
    }
  }
  const lat = Number(one('lat'));
  const lng = Number(one('lng'));
  if (Number.isFinite(lat) && Number.isFinite(lng) && lat < -30 && lat > -35.2 && lng < -53 && lng > -58.6) {
    const delivery = one('envio') === '1';
    return { location: { lat, lng, radiusKm: radiusKm ?? DELIVERY_RADIUS_KM }, label: delivery ? 'tu dirección' : 'cerca tuyo', hasPoint: true, delivery };
  }

  return { location: { city: DEFAULT_ZONE }, label: 'Montevideo', hasPoint: false, zoneId: DEFAULT_ZONE };
}

/** Zones grouped for the location picker: Montevideo barrios first, then the other cities. */
export async function zoneOptions(): Promise<{ label: string; options: { value: string; label: string }[] }[]> {
  const list = await allZones();
  const barrios = await montevideoBarrios();
  const cities = list.filter((zone) => zone.kind === 'city').sort((a, b) => a.name.localeCompare(b.name, 'es'));
  return [
    { label: 'Ciudades', options: cities.map((zone) => ({ value: zoneSlug(zone), label: zone.name })) },
    { label: 'Barrios de Montevideo', options: barrios.map((zone) => ({ value: zoneSlug(zone), label: zone.name })) },
  ];
}

/** Montevideo barrios, alphabetical. */
export async function montevideoBarrios(): Promise<Zone[]> {
  const list = await allZones();
  return list.filter((zone) => zone.city === 'montevideo' && zone.kind !== 'city').sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

/** Catalog location for a zone: a whole city, or a 2 km circle around a barrio. */
export function zoneLocation(zone: Zone): Location {
  return zone.kind === 'city' ? { city: zone.city } : { zone: zone.id, radiusKm: 2 };
}

/** Path of a place's own page: /ciudad/<slug> or /barrio/<slug>. */
export function zonePath(zone: Zone): string {
  return zone.kind === 'city' ? `/ciudad/${zoneSlug(zone)}` : `/barrio/${zoneSlug(zone)}`;
}
