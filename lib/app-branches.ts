import 'server-only';
import type { AppBranch } from './branch-search';
import { catalogAsPage, vendorsWithMenu, type Vendor } from './catalog';
import { keptRead } from './kept-read';

/**
 * Every branch of the delivery app, with its point: what tells which ones have
 * a discount before their menus are searched (lib/branch-search.ts). Measured
 * on 2027-01-02: 3,380 branches in 34 requests of 100. Each process reads them
 * once and keeps them for six hours, since branches hardly change in a day; the
 * first search waits FIRST_READ_MS at most and goes on without the list.
 */

const FRESH_MS = 6 * 3_600_000;
const FIRST_READ_MS = 2500;
const PAGE = 100;

/** Beside where it is, what /descuentos-con-tarjeta shows of it. */
export interface KnownBranch extends AppBranch, Pick<Vendor, 'logo' | 'cuisines'> {
  street: string | null;
  /** Only when somebody rated it. */
  rating: number | null;
}

async function read(): Promise<KnownBranch[]> {
  const started = Date.now();
  const first = await vendorsWithMenu({ page: 1, limit: PAGE });
  const pages = Math.ceil(first.total / PAGE);
  // One page that fails fails the read: a list with holes would hide discounts without a word.
  const rest = await Promise.all(Array.from({ length: Math.max(0, pages - 1) }, (_, index) => vendorsWithMenu({ page: index + 2, limit: PAGE })));
  const branches = [first, ...rest].flatMap(({ items }) =>
    items.map(({ id, name, city, lat, lng, logo, cuisines, address, rating, ratingCount }) => ({
      id,
      name,
      city,
      lat,
      lng,
      logo,
      cuisines,
      street: address?.street ?? null,
      rating: ratingCount ? rating : null,
    })),
  );
  console.info(`[app-branches] ${branches.length} branches read in ${Date.now() - started} ms`);
  return branches;
}

/** Null when they are not known this time. */
export const appBranches = keptRead({ name: 'app-branches', read: () => catalogAsPage(read), none: null, freshMs: FRESH_MS, firstReadMs: FIRST_READ_MS });
