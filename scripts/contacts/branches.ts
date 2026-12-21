/** The catalog's branches with a name and a point: what both contact scripts (OpenStreetMap, Google Maps) start from. */
import { fixMojibake } from '../../lib/contact-match';
import { env } from '../taxonomy/common';

export interface Branch {
  id: string;
  name: string;
  lat: number;
  lng: number;
}

const PAGE_SIZE = 100;

/** Every page of a catalog list, 100 rows at a time. */
export async function catalogPages<T>(path: string, params: Record<string, string> = {}): Promise<T[]> {
  const base = env('CATALOG_API_URL', 'https://menuapi.digitalshopuy.com').replace(/\/+$/, '');
  const key = env('CATALOG_API_KEY');
  const result: T[] = [];
  for (let page = 1; ; page++) {
    const query = new URLSearchParams({ ...params, limit: String(PAGE_SIZE), page: String(page) });
    const response = await fetch(`${base}${path}?${query}`, { headers: { 'X-API-Key': key, Accept: 'application/json' } });
    if (!response.ok) throw new Error(`catalog ${response.status} on ${path} page ${page}`);
    const body = (await response.json()) as { items: T[]; total: number };
    result.push(...body.items);
    if (page * PAGE_SIZE >= body.total || !body.items.length) break;
  }
  return result;
}

export async function branches(): Promise<Branch[]> {
  const items = await catalogPages<{ id: string; name: string | null; lat: number | null; lng: number | null }>('/v1/vendors', { sort: 'name' });
  return items.flatMap((item) => (item.name && item.lat !== null && item.lng !== null ? [{ id: item.id, name: fixMojibake(item.name), lat: item.lat, lng: item.lng }] : []));
}
