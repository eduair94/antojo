/**
 * When to say "you keep coming back to this, follow it": on a page seen before
 * on another occasion, never on arrival. Kept in this browser only. Pure, tested
 * in tests/follow-visits.test.ts.
 */
export interface Visits {
  /** Page id → when it was last opened (ms), the latest last. */
  seen: Record<string, number>;
  /** After a "no" the hint rests until then, on every page. */
  quietUntil: number;
}

export const NO_VISITS: Visits = { seen: {}, quietUntil: 0 };
/** Coming back within the same half hour is the same visit: a click back from another page. */
const SAME_VISIT_MS = 30 * 60_000;
const KEPT = 60;
const REST_MS = 30 * 86_400_000;

export function parseVisits(value: unknown): Visits {
  const { seen, quietUntil } = (value ?? {}) as { seen?: unknown; quietUntil?: unknown };
  const pairs = seen && typeof seen === 'object' ? Object.entries(seen).filter((pair): pair is [string, number] => typeof pair[1] === 'number') : [];
  return { seen: Object.fromEntries(pairs), quietUntil: typeof quietUntil === 'number' ? quietUntil : 0 };
}

/** Notes this visit, and says whether the page was seen on an earlier one. */
export function noteVisit({ seen, quietUntil }: Visits, id: string, now: number): { visits: Visits; again: boolean } {
  const { [id]: last, ...others } = seen;
  const again = last !== undefined && now - last >= SAME_VISIT_MS;
  const kept = Object.entries(others).slice(-(KEPT - 1));
  // Within one visit the first time stays, or a page left open all day would never count as seen before.
  return { visits: { seen: Object.fromEntries([...kept, [id, last === undefined || again ? now : last]]), quietUntil }, again: again && now >= quietUntil };
}

export const notNow = (visits: Visits, now: number): Visits => ({ ...visits, quietUntil: now + REST_MS });
