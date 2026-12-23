/**
 * Every place to eat and every delivery branch the catalog lists, in
 * .cache/tops/places.json: what the names people write are matched against.
 *
 *   npx tsx scripts/tops/catalog.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page, Place, Vendor } from '../../lib/catalog';
import { mapLimit } from '../taxonomy/claude';
import { env } from '../taxonomy/common';
import { TOPS_CACHE, type CatalogPlaces } from './common';

const PAGE = 100;
const PARALLEL = 4;

async function read<T>(path: string, page: number): Promise<Page<T>> {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(`${env('CATALOG_API_URL', 'https://menuapi.digitalshopuy.com').replace(/\/+$/, '')}${path}&limit=${PAGE}&page=${page}`, {
      headers: { 'X-API-Key': env('CATALOG_API_KEY') },
      signal: AbortSignal.timeout(60_000),
    }).catch(() => null);
    if (response?.ok) return (await response.json()) as Page<T>;
    if (attempt === 5) throw new Error(`catalog ${response?.status ?? 'without answer'} on ${path} page ${page}`);
    await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
  }
}

async function all<T>(path: string): Promise<T[]> {
  const first = await read<T>(path, 1);
  const rest = Array.from({ length: Math.ceil(first.total / PAGE) - 1 }, (_, index) => index + 2);
  return [first, ...(await mapLimit(rest, PARALLEL, (page) => read<T>(path, page)))].flatMap((page) => page.items);
}

async function main() {
  const places = await all<Place>('/v1/places?sort=name&include_closed=true');
  const vendors = await all<Vendor>('/v1/vendors?sort=name');
  const result: CatalogPlaces = {
    places: places.map(({ id, name, kind, cityName, street, rating, ratingCount, vendorIds, closed, menuItems, instagram, logo, menuSearch, lat, lng }) => ({
      id,
      name,
      kind,
      city: cityName,
      street,
      rating,
      ratingCount,
      vendorIds,
      closed,
      menuItems: menuItems ?? 0,
      instagram,
      logo,
      menuSearch: menuSearch?.status ?? null,
      lat,
      lng,
    })),
    vendors: vendors.map(({ id, name, city, rating, ratingCount, menuProducts, logo, lat, lng, deliveryMethods }) => ({
      id,
      name: name ?? '',
      city,
      rating,
      ratingCount,
      menuProducts,
      logo,
      lat,
      lng,
      deliveryMethods,
    })),
  };
  mkdirSync(TOPS_CACHE, { recursive: true });
  writeFileSync(join(TOPS_CACHE, 'places.json'), JSON.stringify(result));
  console.log(`${places.length} places, ${vendors.length} branches`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
