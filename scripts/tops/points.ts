import { appHandover } from '../../lib/delivery';
import { placePath } from '../../lib/places';
import type { TopPoint } from '../../lib/tops/schema';
import type { CatalogBranch, CatalogPlace } from './common';

/** About a metre. */
const round = (degrees: number) => Number(degrees.toFixed(5));

/**
 * Where a business is: its branches on the delivery app, and its places that
 * are not one of them. A closed place, or a branch for pickup only, takes no
 * order to an address.
 */
export function points(places: readonly CatalogPlace[], branches: readonly CatalogBranch[]): TopPoint[] {
  const onApp = new Set(branches.map(({ id }) => id));
  return [
    ...branches.flatMap(({ id, lat, lng, deliveryMethods }): TopPoint[] => {
      const delivers = appHandover(deliveryMethods)?.delivery ?? null;
      return lat == null || lng == null || delivers === false ? [] : [{ lat: round(lat), lng: round(lng), href: `/local/${id}`, delivers }];
    }),
    ...places
      .filter(({ closed, vendorIds }) => !closed && !vendorIds.some((id) => onApp.has(id)))
      .map((place): TopPoint => ({ lat: round(place.lat), lng: round(place.lng), href: placePath(place), delivers: null })),
  ];
}
