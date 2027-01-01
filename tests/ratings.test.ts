import { describe, expect, it } from 'vitest';
import { lineId } from '@/lib/favorites';
import { MAX_ASKED, MAX_OWN, isRatedLine, parseOwnRatings, setOwnRating, summary, summaryText, validateAsk, validateVote, type OwnRatings } from '@/lib/ratings';

const VOTER = '3f2b8c1e-9a4d-4c7b-8e21-0123456789ab';
const LINE = lineId('app:12', '345');

describe('what may be rated', () => {
  it('takes the lines as the favorites name them, from the app and from own menus', () => {
    expect(isRatedLine(LINE)).toBe(true);
    expect(isRatedLine(lineId('carta:ChIJ_x-1', 'hasami.uy#b24468077599017d'))).toBe(true);
  });

  it('refuses a place, a dish, spaces and endless ids', () => {
    for (const id of ['lugar:app:12', 'plato:/plato/ramen', 'linea:app:12:', 'linea:app:12:a b', `linea:app:12:${'x'.repeat(201)}`, 7, null]) expect(isRatedLine(id)).toBe(false);
  });
});

describe('validateVote', () => {
  it('reads a vote, and null as taking it back', () => {
    expect(validateVote({ line: LINE, voter: VOTER, rating: 3, extra: 1 })).toEqual({ line: LINE, voter: VOTER, rating: 3 });
    expect(validateVote({ line: LINE, voter: VOTER, rating: null })).toEqual({ line: LINE, voter: VOTER, rating: null });
  });

  it('refuses any other face, a made-up voter and nonsense', () => {
    for (const rating of [0, 4, 2.5, '3', undefined]) expect(validateVote({ line: LINE, voter: VOTER, rating })).toBeNull();
    expect(validateVote({ line: LINE, voter: 'ana', rating: 1 })).toBeNull();
    for (const body of [null, 'x', [], {}]) expect(validateVote(body)).toBeNull();
  });
});

describe('validateAsk', () => {
  it('drops repeats and what is no line', () => {
    expect(validateAsk({ lines: [LINE, LINE, 'x', 4] })).toEqual([LINE]);
  });

  it('refuses none and too many', () => {
    expect(validateAsk({ lines: [] })).toBeNull();
    expect(validateAsk({ lines: Array.from({ length: MAX_ASKED + 1 }, (_, n) => lineId('app:1', String(n))) })).toBeNull();
    expect(validateAsk(null)).toBeNull();
  });
});

describe('summary', () => {
  it('says nothing until five people voted', () => {
    expect(summary({ bad: 0, good: 0, great: 4 })).toBeNull();
    expect(summary({ bad: 1, good: 1, great: 3 })).toEqual({ liked: 4, total: 5 });
  });

  it('shows bad results too', () => {
    expect(summaryText(summary({ bad: 6, good: 1, great: 0 })!)).toBe('Le gustó a 1 de 7');
  });
});

describe('own ratings', () => {
  it('changes one, takes it back and forgets the oldest when full', () => {
    let own: OwnRatings = setOwnRating({}, LINE, 1);
    own = setOwnRating(own, LINE, 3);
    expect(own).toEqual({ [LINE]: 3 });
    expect(setOwnRating(own, LINE, null)).toEqual({});
    for (let n = 0; n < MAX_OWN; n++) own = setOwnRating(own, lineId('app:9', `p${n}`), 2);
    expect(Object.keys(own)).toHaveLength(MAX_OWN);
    expect(own[LINE]).toBeUndefined();
  });

  it('reads what the browser kept and drops what is broken', () => {
    expect(parseOwnRatings({ [LINE]: 2, 'lugar:app:1': 2, [lineId('app:1', 'z')]: 9 })).toEqual({ [LINE]: 2 });
    for (const value of [null, [], 'x', 3]) expect(parseOwnRatings(value)).toEqual({});
  });
});
