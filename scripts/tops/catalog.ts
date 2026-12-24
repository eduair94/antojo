/**
 * Every place to eat and every delivery branch the catalog lists, in
 * .cache/tops/places.json: what the names people write are matched against.
 * And who sells the foods ranked from the menus, in .cache/tops/menu-lines.json.
 *
 *   npx tsx scripts/tops/catalog.ts [--only-menus]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page, Place, PlaceProductHit, ProductHit, Vendor } from '../../lib/catalog';
import { isLineOf } from '../../lib/tops/carta';
import { mapLimit } from '../taxonomy/claude';
import { env } from '../taxonomy/common';
import { TOPS_CACHE, type CatalogPlaces, type MenuLine } from './common';
import { MENU_FOODS } from './foods';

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

/** Every line of the menus (the delivery app's and the places' own) that is the food. */
async function menuLines(food: string, queries: readonly string[]): Promise<MenuLine[]> {
  const found = new Map<string, MenuLine>();
  for (const query of queries) {
    const q = encodeURIComponent(query);
    const [app, own] = await Promise.all([all<ProductHit>(`/v1/products?q=${q}&per_vendor=20`), all<PlaceProductHit>(`/v1/place-products?q=${q}`)]);
    for (const { product, vendor } of app)
      if (isLineOf(food, product)) found.set(`${vendor.id}|${product.id}`, { name: product.name, vendorId: vendor.id, placeId: null, popular: product.mostOrdered === true });
    for (const { product, place } of own)
      if (place && isLineOf(food, product)) found.set(`${place.id}|${product.id}`, { name: product.name, vendorId: null, placeId: place.id, popular: false });
  }
  return [...found.values()];
}

async function readPlaces() {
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
  writeFileSync(join(TOPS_CACHE, 'places.json'), JSON.stringify(result));
  console.log(`${places.length} places, ${vendors.length} branches`);
}

async function readMenus() {
  const lines: Record<string, MenuLine[]> = {};
  for (const { slug, menus } of MENU_FOODS) {
    lines[slug] = await menuLines(slug, menus);
    console.log(`${slug}: ${lines[slug].length} menu lines`);
  }
  writeFileSync(join(TOPS_CACHE, 'menu-lines.json'), JSON.stringify(lines));
}

async function main() {
  mkdirSync(TOPS_CACHE, { recursive: true });
  if (!process.argv.includes('--only-menus')) await readPlaces();
  await readMenus();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
