import type { Place } from './catalog';

/**
 * The rows of the last places this process read in any list. A place found
 * today is linked from its neighbours and its city hours before the listing
 * the sitemap reads once a day has it: Google opened two of them while the
 * catalog hung and got an error page (Sentry ANTOJO-6 and ANTOJO-J,
 * 2026-12-28, both first seen that morning). lib/listed-places.ts asks here
 * for what the stored listing lacks.
 */

/** The page that links a place was drawn shortly before the visit: a few thousand rows of about 1 KB reach back hours. */
const MAX_ROWS = 4000;

const rows = new Map<string, Place>();

/** Keeps the rows, the newest last, and forgets the oldest past `max`. */
export function rememberPlaces(places: readonly Place[], max = MAX_ROWS): void {
  for (const place of places) {
    rows.delete(place.id);
    rows.set(place.id, place);
  }
  for (const id of rows.keys()) {
    if (rows.size <= max) break;
    rows.delete(id);
  }
}

export const seenPlace = (id: string): Place | null => rows.get(id) ?? null;
