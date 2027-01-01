import { describe, expect, it } from 'vitest';
import { rareDishes } from '@/lib/dish';
import type { ExplorerDish } from '@/lib/dish-filter';
import {
  MAX_SEEN,
  RARE_BATCH,
  addSeen,
  inBatches,
  isRecentSeed,
  parseRareQuery,
  parseSeen,
  rareBatch,
  rareHref,
  seedAt,
  shuffled,
  unseenFirst,
  type RareBatch,
} from '@/lib/rare-rail';

/** Read once, outside the tests: the index and what was seen in 92,000 photos take seconds on a busy machine. */
const pool = rareDishes();

const named = (...slugs: string[]) => slugs.map((slug) => ({ slug }));
const slugs = (items: readonly { slug: string }[]) => items.map(({ slug }) => slug);

describe('the order of a seed', () => {
  const items = Array.from({ length: 50 }, (_, index) => index);

  it('is the same every time and keeps every item', () => {
    expect(shuffled(items, 7)).toEqual(shuffled(items, 7));
    expect([...shuffled(items, 7)].sort((a, b) => a - b)).toEqual(items);
  });

  it('changes with the next half hour', () => {
    const now = Date.UTC(2027, 0, 1, 12, 5);
    expect(seedAt(now)).toBe(seedAt(now + 20 * 60_000));
    expect(seedAt(now + 30 * 60_000)).toBe(seedAt(now) + 1);
    expect(shuffled(items, seedAt(now))).not.toEqual(shuffled(items, seedAt(now) + 1));
  });
});

describe('batches', () => {
  it('does not repeat a main word in one batch', () => {
    expect(slugs(inBatches(named('pulpo', 'sashimi-de-pulpo', 'arepa', 'ceviche'), 2))).toEqual(['pulpo', 'arepa', 'sashimi-de-pulpo', 'ceviche']);
  });

  it('shows the repeats when nothing else is left, and loses none', () => {
    expect(slugs(inBatches(named('arepa-reina', 'arepa-pelua', 'arepa-domino'), 2))).toEqual(['arepa-reina', 'arepa-pelua', 'arepa-domino']);
  });

  it('goes through the real dishes once each, and then says there are no more', () => {
    expect(pool.length).toBeGreaterThan(300);
    const shown: string[] = [];
    for (let from: number | null = 0; from != null;) {
      const batch: RareBatch<ExplorerDish> = rareBatch(pool, 99, from);
      shown.push(...slugs(batch.dishes));
      from = batch.next;
    }
    expect(shown).toHaveLength(pool.length);
    expect(new Set(shown).size).toBe(pool.length);
  });

  it('has nothing past the end', () => {
    expect(rareBatch(named('a'), 1, 800)).toEqual({ dishes: [], next: null });
  });
});

describe('the pool', () => {
  it('holds only rare food with a price and a picture', () => {
    for (const dish of pool) {
      expect(dish.rarity).toBeGreaterThanOrEqual(2);
      expect(dish.drinkType).toBeNull();
      expect(dish.median).not.toBeNull();
      expect(dish.illustration ?? dish.photos[0]).toBeTruthy();
    }
  });
});

describe('the question of the row', () => {
  const ask = (query: string) => parseRareQuery(new URLSearchParams(query));

  it('reads what rareHref writes', () => {
    expect(ask(rareHref(12, RARE_BATCH).split('?')[1])).toEqual({ seed: 12, from: RARE_BATCH });
  });

  it('refuses anything else', () => {
    for (const query of [
      '',
      'semilla=1',
      'desde=8',
      'semilla=x&desde=8',
      'semilla=-1&desde=8',
      'semilla=1&desde=7',
      'semilla=1&desde=80000',
      'semilla=9999999999&desde=8',
      'semilla=1e3&desde=8',
    ])
      expect(ask(query), query).toBeNull();
  });
});

describe('the seeds it answers', () => {
  const now = Date.UTC(2027, 0, 8);

  it('are those of the pages of the last week', () => {
    expect(isRecentSeed(seedAt(now), now)).toBe(true);
    expect(isRecentSeed(seedAt(now - 6 * 86_400_000), now)).toBe(true);
    expect(isRecentSeed(seedAt(now - 8 * 86_400_000), now)).toBe(false);
    expect(isRecentSeed(seedAt(now) + 2, now)).toBe(false);
  });
});

describe('what this browser already showed', () => {
  it('goes after what it did not', () => {
    expect(slugs(unseenFirst(named('a', 'b', 'c'), new Set(['a'])))).toEqual(['b', 'c', 'a']);
  });

  it('is read from storage without trusting it', () => {
    expect(parseSeen(['a', 3, null, 'a', 'b'])).toEqual(['a', 'b']);
    expect(parseSeen({ a: 1 })).toEqual([]);
  });

  it('forgets the oldest first', () => {
    const full = Array.from({ length: MAX_SEEN }, (_, index) => `d${index}`);
    const after = addSeen(full, ['d0', 'nuevo']);
    expect(after).toHaveLength(MAX_SEEN);
    expect(after.slice(-2)).toEqual(['d0', 'nuevo']);
    expect(after).not.toContain('d1');
  });
});
