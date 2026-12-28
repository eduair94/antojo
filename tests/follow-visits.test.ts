import { describe, expect, it } from 'vitest';
import { NO_VISITS, noteVisit, notNow, parseVisits } from '@/lib/follow/visits';

const HOUR = 3_600_000;

describe('the hint to follow', () => {
  it('waits for a second occasion', () => {
    const first = noteVisit(NO_VISITS, 'a', 0);
    expect(first.again).toBe(false);
    expect(noteVisit(first.visits, 'a', 60_000).again).toBe(false);
    expect(noteVisit(first.visits, 'a', HOUR).again).toBe(true);
    expect(noteVisit(first.visits, 'b', HOUR).again).toBe(false);
  });

  it('rests on every page after a "no"', () => {
    const { visits } = noteVisit(noteVisit(NO_VISITS, 'a', 0).visits, 'b', 0);
    const quiet = notNow(visits, HOUR);
    expect(noteVisit(quiet, 'b', 2 * HOUR).again).toBe(false);
    expect(noteVisit(quiet, 'b', 40 * 24 * HOUR).again).toBe(true);
  });

  it('keeps a short list, and survives a broken one', () => {
    let visits = NO_VISITS;
    for (let page = 0; page < 200; page++) visits = noteVisit(visits, `p${page}`, page).visits;
    expect(Object.keys(visits.seen)).toHaveLength(60);
    expect(visits.seen.p199).toBe(199);
    for (const broken of [null, 5, { seen: 'x' }, { seen: { a: 'b' }, quietUntil: 'z' }]) expect(parseVisits(broken)).toEqual(NO_VISITS);
  });
});
