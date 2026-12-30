import { distanceKm, nearestZone, type Point } from './insights';

/** Which barrios of Montevideo a place belongs to, for lists filtered by barrio. Pure. */

/** Around a barrio's center, as its own page looks for places (lib/zone-places.ts). */
const IN_BARRIO_KM = 1;
/** A place between barrios goes to the closest one. */
const NEXT_TO_BARRIO_KM = 3;

export interface Barrio extends Point {
  slug: string;
  name: string;
}

export function barriosAround(point: Point, barrios: readonly Barrio[]): Barrio[] {
  const closest = nearestZone(point, [...barrios], NEXT_TO_BARRIO_KM);
  return barrios.filter((barrio) => barrio === closest || distanceKm(point, barrio) <= IN_BARRIO_KM);
}
