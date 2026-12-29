import 'server-only';
import { storedPlaces, type Place, type PlaceDetail, type PlaceQuery } from './catalog';
import { PLACE_LISTINGS } from './places';
import { seenPlace } from './seen-places';

/**
 * A place's row in the listing the sitemap reads every day, from the answers
 * kept on disk (lib/answer-store.ts). It stands in for the place's own answer
 * when the catalog hangs and nobody had opened that page before: 15,048 places
 * are listed and only the opened ones have an answer of their own (Sentry
 * ANTOJO-6, 83 errors by 2026-12-24).
 */

/** The sitemap reads at most this many pages of the listing. */
const MAX_PAGES = 200;
/** Listing pages read from disk at once. */
const BATCH = 16;
const HOUR = 3_600_000;

/** Which page of the listings each place is on. Reading all 151 pages takes about a second, so it is kept for an hour. */
let index: { builtAt: number; pageOf: Promise<Map<string, PlaceQuery>> } | null = null;

async function buildIndex(): Promise<Map<string, PlaceQuery>> {
  const pageOf = new Map<string, PlaceQuery>();
  for (const listing of PLACE_LISTINGS) {
    for (let first = 1; first <= MAX_PAGES; first += BATCH) {
      const queries = Array.from({ length: Math.min(BATCH, MAX_PAGES - first + 1) }, (_, offset) => ({ ...listing, page: first + offset }));
      const pages = await Promise.all(queries.map((query) => storedPlaces(query)));
      pages.forEach((page, at) => page?.items.forEach((item) => pageOf.set(item.id, queries[at])));
      if (pages.every((page) => !page)) break;
    }
  }
  return pageOf;
}

/** What the listing does not say stays empty, and `partial` tells the page not to read that as "it has none". */
function fromRow(row: Place): PlaceDetail {
  return {
    ...row,
    // A row from a search is measured from someone's point, not from this page.
    distanceMeters: null,
    partial: true,
    placeId: null,
    facebook: null,
    postalCode: null,
    reservations: [],
    orderOnline: [],
    menuUrl: null,
    openingHours: null,
    description: null,
    services: [],
    mapsUrl: `https://www.google.com/maps?cid=${row.id}`,
    firstSeenAt: '',
    lastSeenAt: '',
  };
}

/** The place as the stored listing knows it, or as a list read lately showed it (a place newer than the listing); null when neither has it. */
export async function listedPlace(id: string): Promise<PlaceDetail | null> {
  if (!index || Date.now() - index.builtAt > HOUR) index = { builtAt: Date.now(), pageOf: buildIndex() };
  const query = (await index.pageOf).get(id);
  const row = query && (await storedPlaces(query))?.items.find((item) => item.id === id);
  // The listing was read again meanwhile and the place moved to another page: look it up afresh next time.
  if (query && !row) index = null;
  const known = row ?? seenPlace(id);
  return known ? fromRow(known) : null;
}
