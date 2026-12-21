import 'server-only';
import { place as readPlace, searchPlaces, type Place } from './catalog';
import { ownPrices, type OwnPrices } from './own-price';
import { placePath } from './places';

/**
 * The own menus (their websites) of the places that are also on the delivery
 * app, by app branch: what lets a list show both prices of a dish.
 *
 * Size, measured on the live catalog 2026-12-21: 59 places, 62 branches,
 * 2,567 menu lines. Reading them is one list request plus one per place
 * (60 requests, 2-4 s cold through the catalog client's 16 slots), so it is
 * read once per process and kept for half an hour: pages get the copy in
 * memory at once and a stale copy while it is read again. Only the very
 * first pages after a start wait for it, and at most FIRST_READ_MS: past
 * that they render without own prices (until their next revalidation) and
 * the read goes on in the background. `next build` has no visitor waiting
 * and its pages are served for half an hour, so there the read is awaited
 * whole. The work grows with the number of places on both sides, not with
 * the catalog; past a few hundred it belongs in the catalog API.
 */

export interface OwnMenu {
  /** The place's page on this site, at its menu. */
  href: string;
  prices: OwnPrices;
}

/** App branch id → the own menu of its place. */
export type OwnMenus = ReadonlyMap<string, OwnMenu>;

const NONE: OwnMenus = new Map();
const FRESH_MS = 30 * 60 * 1000;
const FIRST_READ_MS = 2500;
const BUILDING = process.env.NEXT_PHASE === 'phase-production-build';
const PAGE = 100;
/** 1,000 places: far past today's 59; a read that reaches it is logged. */
const MAX_PAGES = 10;

/** One place's entry, or null when its menu is empty or unreadable (one bad place does not cost the others). */
export async function ownMenuOf(found: Pick<Place, 'id' | 'name'>): Promise<OwnMenu | null> {
  try {
    const detail = await readPlace(found.id);
    const prices = ownPrices(detail.menu?.items ?? []);
    return prices.size > 0 ? { href: `${placePath(found)}#carta`, prices } : null;
  } catch (error) {
    console.error('[own-menus]', found.id, error instanceof Error ? error.message : error);
    return null;
  }
}

async function read(): Promise<OwnMenus> {
  const started = Date.now();
  const places: Place[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const answer = await searchPlaces({ hasMenu: true, onApp: true, sort: 'name', page, limit: PAGE });
    places.push(...answer.items);
    if (answer.items.length < PAGE) break;
    if (page === MAX_PAGES) console.warn(`[own-menus] more than ${MAX_PAGES * PAGE} places on both sides: move this join into the catalog API`);
  }
  const menus = await Promise.all(places.map((found) => ownMenuOf(found)));
  const byBranch = new Map<string, OwnMenu>();
  places.forEach((found, index) => {
    const menu = menus[index];
    if (menu) for (const branch of found.vendorIds) byBranch.set(branch, menu);
  });
  console.info(`[own-menus] ${places.length} places, ${byBranch.size} app branches with an own menu, read in ${Date.now() - started} ms`);
  return byBranch;
}

let kept: { menus: OwnMenus; at: number } | null = null;
let reading: Promise<OwnMenus> | null = null;

function refresh(): Promise<OwnMenus> {
  reading ??= read()
    .then((menus) => {
      kept = { menus, at: Date.now() };
      return menus;
    })
    .catch((error) => {
      console.error('[own-menus]', error instanceof Error ? error.message : error);
      return kept?.menus ?? NONE;
    })
    .finally(() => {
      reading = null;
    });
  return reading;
}

/** Own menus by app branch. Never throws and never holds a page for long: an empty map means "no own prices this time". */
export async function ownMenus(): Promise<OwnMenus> {
  if (kept) {
    if (Date.now() - kept.at > FRESH_MS) void refresh();
    return kept.menus;
  }
  if (BUILDING) return refresh();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<OwnMenus>((resolve) => {
    timer = setTimeout(() => resolve(NONE), FIRST_READ_MS);
  });
  try {
    return await Promise.race([refresh(), late]);
  } finally {
    clearTimeout(timer);
  }
}
