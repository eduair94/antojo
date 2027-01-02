import type { PlaceKind } from './catalog';
import { openStatus, type Interval } from './opening';
import { kindInfo } from './places';

/**
 * /abierto-ahora: the kinds of place it lists, what each list is called and
 * which places go in it. Pure, tested in tests/open-now.test.ts.
 */

export const OPEN_PATH = '/abierto-ahora';

/** What people look for open, most searched first (DataForSEO, 2027-01-01, Uruguay: about 1,700 searches a month of "… abierto ahora" and "… abierto hoy"). */
export const OPEN_KINDS = ['restaurant', 'pizzeria', 'bakery', 'bar', 'burger', 'rotiseria', 'ice_cream', 'cafe'] as const satisfies readonly PlaceKind[];

/** "el restaurante", "el bar": the rest are feminine in Spanish. */
const MASCULINE: ReadonlySet<PlaceKind> = new Set(['restaurant', 'bar']);

/** "Pizzerías abiertas ahora", "Bares abiertos ahora". */
export const openHeading = (kind: PlaceKind): string => `${kindInfo(kind).label} ${MASCULINE.has(kind) ? 'abiertos' : 'abiertas'} ahora`;

/** The list of a kind on that page, or the page itself when it has none of it. */
export const openPath = (kind?: PlaceKind): string => (kind && (OPEN_KINDS as readonly PlaceKind[]).includes(kind) ? `${OPEN_PATH}#${kindInfo(kind).slug}` : OPEN_PATH);

export interface WithHours<P> {
  place: P;
  intervals: Interval[];
}

/** The places open at `now`, in the order they came, and the one that opens first among the rest. */
export function splitOpen<P>(places: readonly WithHours<P>[], now: Date): { open: WithHours<P>[]; next: { place: P; when: string; time: string } | null } {
  const open: WithHours<P>[] = [];
  let next: { place: P; when: string; time: string; minutesUntil: number } | null = null;
  for (const entry of places) {
    const status = openStatus({ intervals: entry.intervals, source: 'google' }, now);
    if (status.state === 'open') open.push(entry);
    else if (status.state === 'closed' && status.opens && (!next || status.opens.minutesUntil < next.minutesUntil)) next = { place: entry.place, ...status.opens };
  }
  return { open, next: next && { place: next.place, when: next.when, time: next.time } };
}
