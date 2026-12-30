import { describe, expect, it } from 'vitest';
import type { ProductHit } from '@/lib/catalog';
import { parseSearch } from '@/lib/search';
import { lineSearches, matchesPostFilters } from '@/lib/search-lines';

const hit = (name: string, extra: { section?: string; description?: string } = {}) =>
  ({ product: { name, section: null, description: null, ...extra }, vendor: { id: '1', name: 'Local', deliveryMethods: [] } }) as unknown as ProductHit;

describe('lineSearches', () => {
  it('looks for the words in the names of products', () => {
    expect(lineSearches({ q: 'pizza', dieta: [] }, ['pizzas'])).toEqual({ searches: ['pizza', 'pizzas'], match: 'name' });
    expect(lineSearches({ q: undefined, dieta: [] }, [])).toEqual({ searches: [], match: 'name' });
  });

  it('looks for a diet anywhere in the menu, with the words beside it', () => {
    const { searches, match } = lineSearches({ q: 'pizza', dieta: ['sin-tacc'] }, []);
    expect(match).toBe('menu');
    expect(searches).toEqual(expect.arrayContaining(['pizza sin gluten', 'pizza sin tacc']));
    expect(lineSearches({ q: undefined, dieta: ['vegano'] }, []).searches).toContain('vegano');
  });

  it('never asks for more than eight searches', () => {
    expect(lineSearches({ q: 'pizza', dieta: ['vegetariano'] }, ['pizzas', 'pizzeta']).searches).toHaveLength(8);
  });
});

describe('a search with a diet', () => {
  it('keeps the lines whose menu states it, never an ordinary one', () => {
    const state = parseSearch({ q: 'pizza', dieta: 'sin-tacc' });
    expect(matchesPostFilters(hit('Pizza sin gluten'), state)).toBe(true);
    expect(matchesPostFilters(hit('Pizza muzzarella', { section: 'Pizzas sin TACC' }), state)).toBe(true);
    expect(matchesPostFilters(hit('Pizza muzzarella'), state)).toBe(false);
    expect(matchesPostFilters(hit('Pizza muzzarella', { description: 'No apta para celíacos' }), state)).toBe(false);
  });
});
