import type { Location, Vendor, Zone } from './catalog';
import { distanceMeters } from './contact-match';

/**
 * Searching only the branches that matter. The catalog knows nothing of card
 * discounts, so a filter over the first lines it answers finds no place when
 * few have one (OCA: 27 of the 2,153 branches of Montevideo, 2027-01-02): the
 * page said there was nothing. With the branches known beforehand, the catalog
 * is asked for their lines alone and the answer is whole. Pure, tested in
 * tests/branch-search.test.ts.
 */

export type AppBranch = Pick<Vendor, 'id' | 'name' | 'city' | 'lat' | 'lng'>;

/** The longest list of branches the catalog takes in one request (201 is an error), about 28 of them. */
const MAX_IDS_LENGTH = 200;
/** How a branch with no line that counts is read again: 20 lines of each of five branches (the most the catalog gives of one), then its whole menu, one branch a request. */
export const DEEPER = [
  { lines: 20, branches: 5 },
  { lines: null, branches: 1 },
] as const;
/** Requests one search may take this way: one and a half rounds of the catalog client's 16 slots. */
const MAX_REQUESTS = 24;

/** The branches of a place: its city, or the circle around its point. Null when nobody knows where the barrio is. */
export function branchesIn(branches: readonly AppBranch[], location: Location, zones: readonly Pick<Zone, 'id' | 'lat' | 'lng'>[]): AppBranch[] | null {
  const { city, zone, lat, lng, radiusKm } = location;
  const centre = zone ? zones.find(({ id }) => id === zone) : lat != null && lng != null ? { lat, lng } : null;
  if (centre && radiusKm) {
    return branches.filter((branch) => branch.lat != null && branch.lng != null && distanceMeters({ lat: branch.lat, lng: branch.lng }, centre) <= radiusKm * 1000);
  }
  if (zone || lat != null) return null;
  return city ? branches.filter((branch) => branch.city === city) : [...branches];
}

/** The ids as the lists the catalog takes, one per request. */
export function idBatches(ids: readonly string[]): string[] {
  const batches: string[] = [];
  for (const id of ids) {
    const last = batches.at(-1);
    if (last !== undefined && last.length + 1 + id.length <= MAX_IDS_LENGTH) batches[batches.length - 1] = `${last},${id}`;
    else batches.push(id);
  }
  return batches;
}

/** How many searches may read every batch. None when the batches are too many: many places have a discount then, so the first lines already hold plenty. */
export const searchesThatFit = (batches: readonly string[]): number => (batches.length > 0 ? Math.floor(MAX_REQUESTS / batches.length) : Infinity);

/**
 * The branches to read deeper, in lists of `size`: those that gave as many
 * lines as were asked of them (`asked`) and none that counts, as when the
 * newest three are drinks or the 20 dearest are combos. Without it 47 of the
 * 413 discounted branches of Montevideo never appeared, and the order changed
 * which ones did (2027-01-02). `all` is false when some are left out.
 */
export function deeperBatches<T extends { vendor: { id: string } }>(
  read: readonly T[],
  keep: (hit: T) => boolean,
  asked: number,
  size: number,
): { batches: string[]; all: boolean } {
  const lines = new Map<string, number>();
  for (const { vendor } of read) lines.set(vendor.id, (lines.get(vendor.id) ?? 0) + 1);
  const shown = new Set(read.filter(keep).map(({ vendor }) => vendor.id));
  const ids = [...lines].filter(([id, count]) => count >= asked && !shown.has(id)).map(([id]) => id);
  const batches = Array.from({ length: Math.ceil(ids.length / size) }, (_, index) => ids.slice(index * size, (index + 1) * size).join(','));
  return { batches: batches.slice(0, MAX_REQUESTS), all: batches.length <= MAX_REQUESTS };
}
