import { describe, expect, it } from 'vitest';
import { MAX_RECENT, addRecent } from '@/lib/recent-searches';

describe('addRecent', () => {
  it('puts the new search first and drops its earlier copies, ignoring accents and case', () => {
    expect(addRecent(['ramen', 'Milanesa', 'chivito'], '  milanésa ')).toEqual(['milanésa', 'ramen', 'chivito']);
  });

  it('keeps only the newest searches', () => {
    const list = Array.from({ length: MAX_RECENT }, (_, index) => `plato ${index}`);
    const next = addRecent(list, 'ceviche');
    expect(next).toHaveLength(MAX_RECENT);
    expect(next[0]).toBe('ceviche');
    expect(next).not.toContain(`plato ${MAX_RECENT - 1}`);
  });

  it('ignores an empty search', () => {
    expect(addRecent(['ramen'], '   ')).toEqual(['ramen']);
  });
});
