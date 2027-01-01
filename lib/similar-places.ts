import type { Place } from './catalog';
import { distanceMeters } from './contact-match';
import { kindInfo } from './places';

/**
 * Where to send whoever opens the page of a place without a menu here: the
 * closest places of the same kind whose menu has prices. Those pages get many
 * of the visits from Google ("confitería ... lista de precios") and had
 * nothing to answer them with. Pure, tested.
 */

/** Farther than this nobody goes, or gets a delivery from, for the same food. */
const MAX_METERS = 10_000;

/** Whether its menu has prices here: its own, or an app branch's. */
export const hasPrices = (place: Pick<Place, 'vendorIds' | 'menuItems'>): boolean => place.vendorIds.length > 0 || Boolean(place.menuItems);

/** The closest first, each with its distance. */
export function closestAlike<P extends Place>(of: Pick<Place, 'id' | 'kind' | 'lat' | 'lng'>, places: readonly P[], most: number): P[] {
  return places
    .filter((place) => place.kind === of.kind && place.id !== of.id && !place.closed && hasPrices(place))
    .map((place) => ({ ...place, distanceMeters: Math.round(distanceMeters(of, place)) }))
    .filter((place) => place.distanceMeters <= MAX_METERS)
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, most);
}

/** "Panaderías y confiterías cerca, con precios". */
export function alikeTitle(kind: Place['kind']): string {
  const info = kindInfo(kind);
  return `${info.heading ?? info.label} cerca, con precios`;
}
