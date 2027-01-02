import 'server-only';
import { cache } from 'react';
import { zones, type Location, type Zone } from './catalog';
import { DELIVERY_RADIUS_KM } from './addresses';
import type { Result } from './data';
import { cityName } from './format';
import { keepLastGood } from './keep-last-good';
import { DEFAULT_ZONE } from './search';

export { DEFAULT_ZONE };

/** The catalog's zone list, read once per request; a failed read is kept as a failure, not an empty list. */
const zoneRead = cache(async (): Promise<Result<Zone[]>> => {
  try {
    return { ok: true, value: (await zones()).items };
  } catch (error) {
    console.error('[catalog] zones:', error instanceof Error ? error.message : JSON.stringify(error));
    return { ok: false, error: 'zones' };
  }
});

/** Every zone the catalog knows (cities and Montevideo barrios), fetched once per request; empty when the catalog fails. */
export const allZones = cache(async (): Promise<Zone[]> => {
  const read = await zoneRead();
  return read.ok ? read.value : [];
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

/**
 * The zone a URL names. With no zone list (catalog down) every slug would
 * look unknown and the page would answer 404, cached like any render (every
 * /ciudad, /barrio and dish-in-zone page, 2026-12-21): keepLastGood throws
 * instead, so the last good render stays.
 */
export async function zoneBySlug(slug: string): Promise<Zone | undefined> {
  const read = await zoneRead();
  keepLastGood(read);
  const list = read.ok ? read.value : [];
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
  /** Only a zone requested by the visitor, never the implicit Montevideo fallback. */
  zone?: Zone;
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
      if (zone.kind === 'city' && !radiusKm) return { location: { city: zone.city }, label: zone.name, hasPoint: false, zoneId: zone.id, zone };
      return { location: { zone: zone.id, radiusKm: radiusKm ?? 2 }, label: zoneLabel(zone), hasPoint: true, zoneId: zone.id, zone };
    }
  }
  const lat = Number(one('lat'));
  const lng = Number(one('lng'));
  if (Number.isFinite(lat) && Number.isFinite(lng) && lat < -30 && lat > -35.2 && lng < -53 && lng > -58.6) {
    const delivery = one('envio') === '1';
    return { location: { lat, lng, radiusKm: radiusKm ?? DELIVERY_RADIUS_KM }, label: delivery ? 'tu dirección' : 'cerca tuyo', hasPoint: true, delivery };
  }

  // With an implicit city, the list can still use the chosen radius. The map can use a saved point instead.
  if (radiusKm && !zoneParam && !one('lat') && !one('lng')) {
    return { location: { zone: DEFAULT_ZONE, radiusKm }, label: 'Montevideo', hasPoint: true, zoneId: DEFAULT_ZONE };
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
