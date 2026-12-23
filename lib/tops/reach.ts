/**
 * Whether a business of a ranking delivers to an address, by the one of its
 * places that serves it best. Pure, tested in tests/tops-reach.test.ts. Same
 * estimate as lib/delivery.ts: no source publishes delivery areas, so nothing
 * here promises that an order arrives.
 */
import { deliveryArea, reach } from '../delivery';
import type { TopPoint } from './schema';

/** From best to worst: delivers and is near, delivers and is at the limit, near but nobody says whether it delivers, too far. */
export const TOP_REACHES = ['likely', 'edge', 'ask', 'far'] as const;
export type TopReach = (typeof TOP_REACHES)[number];

export interface Served {
  reach: TopReach;
  /** From that place to the address. */
  meters: number;
  href: string;
}

function served({ lat, lng, href, delivers }: TopPoint, address: { lat: number; lng: number }): Served {
  const { verdict, meters } = reach(deliveryArea({ lat, lng }), address);
  if (verdict === 'outside') return { reach: 'far', meters, href };
  if (!delivers) return { reach: 'ask', meters, href };
  return { reach: verdict === 'inside' ? 'likely' : 'edge', meters, href };
}

/** The place that serves the address best, the nearest among equals; null when we do not know where any is. */
export function bestServed(points: readonly TopPoint[], address: { lat: number; lng: number }): Served | null {
  let best: Served | null = null;
  for (const point of points) {
    const found = served(point, address);
    const better = best ? TOP_REACHES.indexOf(found.reach) - TOP_REACHES.indexOf(best.reach) || found.meters - best.meters : -1;
    if (better < 0) best = found;
  }
  return best;
}

/** How many businesses there are of each kind. */
export function countReaches(places: readonly (readonly TopPoint[])[], address: { lat: number; lng: number }): Record<TopReach, number> {
  const counts: Record<TopReach, number> = { likely: 0, edge: 0, ask: 0, far: 0 };
  for (const points of places) {
    const best = bestServed(points, address);
    if (best) counts[best.reach]++;
  }
  return counts;
}

/** "12 con envío probable, 1 en el límite y 5 para consultar"; null when none is near. */
export function reachSummary({ likely, edge, ask }: Record<TopReach, number>): string | null {
  const parts = [likely > 0 && `${likely} con envío probable`, edge > 0 && `${edge} en el límite`, ask > 0 && `${ask} para consultar`].filter((part) => part !== false);
  if (parts.length === 0) return null;
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} y ${parts[parts.length - 1]}`;
}
