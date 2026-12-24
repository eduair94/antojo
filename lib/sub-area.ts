import type { PlaceProductHit, ProductHit } from './catalog';
import { distanceKm, type Point } from './insights';

/**
 * The part of a country-wide answer that belongs to a city or lies around a
 * point, with the distance the catalog would have sent. Pure functions only.
 */
export type SubArea = { city: string } | { center: Point; radiusKm: number };

/** Metres from the area's centre (null for a city), or undefined when the place is outside. */
function metersIn(area: SubArea, place: { city: string | null; lat: number | null; lng: number | null }): number | null | undefined {
  if ('city' in area) return place.city === area.city ? null : undefined;
  if (place.lat == null || place.lng == null) return undefined;
  const km = distanceKm(area.center, { lat: place.lat, lng: place.lng });
  return km <= area.radiusKm ? Math.round(km * 1000) : undefined;
}

export function hitsIn(area: SubArea, hits: readonly ProductHit[]): ProductHit[] {
  return hits.flatMap((hit) => {
    const distanceMeters = metersIn(area, hit.vendor);
    return distanceMeters === undefined ? [] : [{ ...hit, vendor: { ...hit.vendor, distanceMeters } }];
  });
}

export function placeHitsIn(area: SubArea, hits: readonly PlaceProductHit[]): PlaceProductHit[] {
  return hits.flatMap((hit) => {
    const distanceMeters = hit.place ? metersIn(area, hit.place) : undefined;
    return distanceMeters === undefined ? [] : [{ ...hit, place: { ...hit.place!, distanceMeters } }];
  });
}
