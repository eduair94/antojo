import { describe, expect, it } from 'vitest';
import { googleScore, pooled, rankBroad, type Candidate } from '../scripts/tops/broad';
import type { Opinion } from '../scripts/tops/rank';

const TODAY = '2026-12-23';
const place = (entity: string, rating: number, count: number, specialist = true): Candidate => ({ entity, reviews: { rating, count }, specialist });
const said = (entity: string, people: number, extra: Partial<Opinion> = {}): Opinion[] =>
  Array.from({ length: people }, (_, index) => ({
    entity,
    person: `${extra.stance ?? 'bueno'}-${index}`,
    stance: 'bueno',
    source: 'reddit',
    score: 1,
    at: '2026-12-01',
    ...extra,
  }));
const order = (candidates: Candidate[], opinions: Opinion[] = []) => rankBroad(candidates, opinions, TODAY).map(({ entity }) => entity);

describe('the score on Google Maps', () => {
  it('of a chain is that of its open places, by their reviews', () => {
    const open = { closed: null };
    expect(
      pooled([
        { rating: 4.8, ratingCount: 300, ...open },
        { rating: 4, ratingCount: 100, ...open },
        { rating: 1, ratingCount: 900, closed: 'permanent' },
      ]),
    ).toEqual({ rating: 4.6, count: 400 });
    expect(pooled([{ rating: null, ratingCount: null, ...open }])).toBeNull();
  });

  it('is worth more from thousands than a perfect one from a few', () => {
    expect(googleScore({ rating: 4.8, count: 3000 })).toBeGreaterThan(googleScore({ rating: 5, count: 110 }));
  });

  it('counts more than how many reviews there are', () => {
    expect(googleScore({ rating: 4.7, count: 320 })).toBeGreaterThan(googleScore({ rating: 4.1, count: 9000 }));
  });
});

describe('the ranking of every source', () => {
  it('puts first the place the sources agree on', () => {
    const rows = rankBroad([place('solo-google', 4.8, 4000), place('todos', 4.7, 2000)], [...said('todos', 12), ...said('todos', 2, { source: 'press', press: 'jury' })], TODAY);
    expect(rows.map(({ entity }) => entity)).toEqual(['todos', 'solo-google']);
    expect(rows[0].tier).toBe('S');
  });

  it('has room for a good place nobody mentions, below the first tier', () => {
    const rows = rankBroad([place('callada', 4.7, 319)], [], TODAY);
    expect(rows).toMatchObject([{ entity: 'callada', tally: null, tier: 'A' }]);
  });

  it('leaves out few reviews, and the places critics win', () => {
    expect(order([place('nueva', 5, 40), place('mala', 4.6, 900), place('bien', 4.4, 500)], said('mala', 6, { stance: 'malo' }))).toEqual(['bien']);
  });

  it('takes the score of a place of another kind only when people name it for the food', () => {
    const bar = place('bar', 4.6, 5000, false);
    expect(order([bar], said('bar', 2))).toEqual([]);
    expect(order([bar], said('bar', 3))).toEqual(['bar']);
  });
});
