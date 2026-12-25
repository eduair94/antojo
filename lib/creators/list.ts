import 'server-only';
import { cache } from 'react';
import { montevideoBarrios, zoneSlug } from '../location';
import { businessList, type BusinessList } from './businesses';
import { creatorsData } from './index';

/** What /videos lists. Without the catalog's barrios the list is whole and only the barrio filter is missing until the next render. */
export const businessesWithVideos = cache(async (): Promise<BusinessList> => {
  const barrios = await montevideoBarrios();
  return businessList(
    creatorsData(),
    barrios.map((zone) => ({ slug: zoneSlug(zone), name: zone.name, lat: zone.lat, lng: zone.lng })),
  );
});
