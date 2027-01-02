import 'server-only';
import { searchPlaces, type Place } from './catalog';
import { attempt, type Result } from './data';
import { HOURS_BATCH } from './map';
import { mapHours } from './map-data';
import { OPEN_KINDS, type WithHours } from './open-kinds';
import { DEFAULT_ZONE } from './search';

/** Places of each kind whose hours are read: the best rated of the city. The catalog answers the hours one place at a time. */
const PER_KIND = 16;
/** Hours change rarely, and every read is a whole place with its menu: the lists are read again after this long. */
const KEEP_MS = 30 * 60_000;
/** From here on, any answer is better than the old one. */
const TOO_OLD_MS = 24 * 60 * 60_000;

export type OpenLists = { kind: (typeof OPEN_KINDS)[number]; places: WithHours<Place>[] }[];

async function readLists(): Promise<Result<OpenLists>> {
  return attempt(async () => {
    const pages = await Promise.all(OPEN_KINDS.map((kind) => searchPlaces({ city: DEFAULT_ZONE, kinds: [kind], sort: 'score', limit: PER_KIND })));
    const ids = pages.flatMap((page) => page.items.map((place) => `carta:${place.id}`));
    const batches = await Promise.all(Array.from({ length: Math.ceil(ids.length / HOURS_BATCH) }, (_, at) => mapHours(ids.slice(at * HOURS_BATCH, (at + 1) * HOURS_BATCH))));
    const hours = Object.assign({}, ...batches) as Awaited<ReturnType<typeof mapHours>>;
    return OPEN_KINDS.map((kind, at) => ({
      kind,
      places: pages[at].items.flatMap((place) => {
        const intervals = hours[`carta:${place.id}`];
        return intervals?.length ? [{ place, intervals }] : [];
      }),
    }));
  });
}

/** How many places have hours in some lists. */
const known = (lists?: Result<OpenLists>) => (lists?.ok ? lists.value.reduce((sum, { places }) => sum + places.length, 0) : 0);

/** The last lists worth keeping, and the read under way. */
let kept: { at: number; lists: Result<OpenLists> } | null = null;
let reading: Promise<Result<OpenLists>> | null = null;

/**
 * The best rated places of Montevideo of each kind, with their week's hours.
 * Who is open is worked out by whoever shows them. Only the first visit after
 * a start waits for the read; later ones get the lists kept, and old ones are
 * read again meanwhile.
 */
export async function openLists(): Promise<Result<OpenLists>> {
  if (!reading && (!kept || Date.now() - kept.at > KEEP_MS)) {
    reading = readLists().then((lists) => {
      // A read that failed, or that missed the hours of many places while the catalog was slow, does not replace a good one.
      const old = !kept || Date.now() - kept.at > TOO_OLD_MS;
      if (known(lists) > 0 && (old || known(lists) >= known(kept?.lists) * 0.8)) kept = { at: Date.now(), lists };
      reading = null;
      return lists;
    });
  }
  return kept?.lists ?? reading!;
}
