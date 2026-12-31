import { describe, expect, it, vi } from 'vitest';
import { movedDishPath } from '@/lib/dish';
import { searchHref } from '@/lib/search';
import config from '../next.config';

// The taxonomy changes on every refresh. Keep these retired pages as fixtures.
vi.mock('@/lib/taxonomy', async (original) => ({
  ...(await original<object>()),
  dishRedirect: (slug: string) => ({
    category: new Map([
      ['cafe-americano-con-chipa', 'combos'],
      ['masa-de-empanadas', 'almacen'],
      ['alfajor-de-chaja', 'postres'],
      ['old-drink', 'bebidas'],
    ]).get(slug),
  }),
}));

describe('retired dishes', () => {
  it('looks up the original words when the category has no public page, keeping the area', () => {
    expect(movedDishPath('cafe-americano-con-chipa', 'pocitos')).toBe(searchHref({ q: 'cafe americano con chipa', zona: 'pocitos' }));
    expect(movedDishPath('masa-de-empanadas')).toBe(searchHref({ q: 'masa de empanadas' }));
  });

  it('keeps public categories, drinks and unknown pages distinct', () => {
    expect(movedDishPath('alfajor-de-chaja')).toBe('/categoria/postres');
    expect(movedDishPath('old-drink')).toBe('/bebidas');
    expect(movedDishPath('unknown')).toBeUndefined();
  });

  it('also catches visitors who cached the old permanent redirect', async () => {
    const rules = await config.redirects!();
    expect(rules).toContainEqual(expect.objectContaining({ source: '/categoria/combos', destination: searchHref({ q: 'combo' }) }));
    expect(rules).toContainEqual(expect.objectContaining({ source: '/categoria/almacen', destination: searchHref({ q: 'almacen' }) }));
  });
});
