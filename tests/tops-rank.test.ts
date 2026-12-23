import { describe, expect, it } from 'vitest';
import { onePerPerson, rank, tally, tierOf, weight, type Opinion } from '../scripts/tops/rank';

const TODAY = '2026-12-23';
const opinion = (entity: string, person: string, extra: Partial<Opinion> = {}): Opinion => ({
  entity,
  person,
  stance: 'bueno',
  source: 'reddit',
  score: 1,
  at: '2026-12-01',
  ...extra,
});
const crowd = (entity: string, people: number, extra: Partial<Opinion> = {}) =>
  Array.from({ length: people }, (_, index) => opinion(entity, `${extra.stance ?? 'bueno'}-${index}`, extra));

describe('what an opinion weighs', () => {
  it('halves every three years', () => {
    const now = weight({ source: 'reddit', score: 1, at: TODAY }, TODAY);
    expect(weight({ source: 'reddit', score: 1, at: '2023-12-24' }, TODAY)).toBeCloseTo(now / 2, 2);
  });

  it('grows with other readers’ votes, up to three times', () => {
    const plain = weight({ source: 'reddit', score: 1, at: TODAY }, TODAY);
    expect(weight({ source: 'reddit', score: -8, at: TODAY }, TODAY)).toBe(plain);
    expect(weight({ source: 'reddit', score: 16, at: TODAY }, TODAY)).toBeCloseTo(plain * 3);
    expect(weight({ source: 'reddit', score: 9000, at: TODAY }, TODAY)).toBeCloseTo(plain * 3);
  });

  it('is more for a jury than for a list', () => {
    expect(weight({ source: 'press', press: 'jury', score: 0, at: TODAY }, TODAY)).toBeGreaterThan(weight({ source: 'press', press: 'list', score: 0, at: TODAY }, TODAY));
  });
});

describe('one opinion per person', () => {
  it('keeps the newest', () => {
    const kept = onePerPerson([opinion('hdp', 'ana', { at: '2024-01-01', stance: 'mejor' }), opinion('hdp', 'ana', { at: '2026-01-01', stance: 'malo' }), opinion('rudy', 'ana')]);
    expect(kept).toHaveLength(2);
    expect(kept.find(({ entity }) => entity === 'hdp')?.stance).toBe('malo');
  });

  it('does not let one person fill a place’s count', () => {
    const [row] = tally(
      Array.from({ length: 20 }, () => opinion('hdp', 'ana')),
      TODAY,
    );
    expect(row.people).toBe(1);
  });
});

describe('the ranking', () => {
  it('leaves out places with fewer than three people, and the ones mostly criticised', () => {
    const rows = rank(tally([...crowd('hdp', 10), ...crowd('dos', 2), ...crowd('mala', 2), ...crowd('mala', 9, { stance: 'malo' })], TODAY));
    expect(rows.map(({ entity }) => entity)).toEqual(['hdp']);
  });

  it('puts a well loved place above a more talked about one with many critics', () => {
    const rows = rank(tally([...crowd('querida', 40), ...crowd('discutida', 50), ...crowd('discutida', 25, { stance: 'malo' })], TODAY));
    expect(rows.map(({ entity }) => entity)).toEqual(['querida', 'discutida']);
  });

  it('lists a whole tier before the next one', () => {
    const rows = rank(tally([...crowd('muchos', 14), ...crowd('pocos', 5, { stance: 'mejor', score: 4 })], TODAY));
    expect(rows.map(({ entity, tier }) => [entity, tier])).toEqual([
      ['muchos', 'S'],
      ['pocos', 'A'],
    ]);
    expect(rows[1].index).toBeGreaterThan(rows[0].index);
  });

  it('counts for and against apart', () => {
    const [row] = rank(tally([...crowd('hdp', 8, { stance: 'mejor' }), ...crowd('hdp', 2, { stance: 'regular' })], TODAY));
    expect(row).toMatchObject({ people: 10, inFavour: 8, against: 2, favourite: 8 });
  });
});

describe('tiers', () => {
  it('ask for people, not only for a good share', () => {
    expect(tierOf(1, 20)).toBe('S');
    expect(tierOf(1, 5)).toBe('A');
    expect(tierOf(0.95, 3)).toBe('B');
    expect(tierOf(0.2, 300)).toBe('C');
  });
});
