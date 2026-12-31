import { describe, expect, it } from 'vitest';
import type { ProductHit } from '@/lib/catalog';
import { parseSearch } from '@/lib/search';
import { lineSearches, matchesPostFilters } from '@/lib/search-lines';

const hit = (name: string, extra: { section?: string; description?: string } = {}) =>
  ({ product: { name, section: null, description: null, ...extra }, vendor: { id: '1', name: 'Local', deliveryMethods: [] } }) as unknown as ProductHit;

describe('lineSearches', () => {
  it('looks for the words in the names of products', () => {
    expect(lineSearches({ q: 'pizza', dieta: [] }, ['pizzas'])).toMatchObject({ searches: ['pizza', 'pizzas'], match: 'name', cut: false });
    expect(lineSearches({ q: undefined, dieta: [] }, [])).toMatchObject({ searches: [], match: 'name', cut: false });
  });

  it('looks for a diet anywhere in the menu, with the words beside it', () => {
    const { searches, match } = lineSearches({ q: 'pizza', dieta: ['sin-tacc'] }, []);
    expect(match).toBe('full');
    expect(searches).toEqual(expect.arrayContaining(['pizza sin gluten', 'pizza sin tacc']));
    expect(lineSearches({ q: undefined, dieta: ['vegano'] }, []).searches).toContain('vegano');
    expect(lineSearches({ q: 'pizza', dieta: ['vegano', 'sin-tacc'], apto: true }, []).searches).toEqual(['pizza celiaco', 'pizza celiaca']);
  });

  it('with a diet, keeps the lines that are the words and not the ones made with them', () => {
    const { isAbout } = lineSearches({ q: 'pizzas de queso', dieta: ['vegano'] }, ['pizzeta']);
    const line = (name: string, section: string | null = null, description: string | null = null) => ({ name, section, description });
    expect(isAbout(line('Pizza con quesos', null, 'Vegana'))).toBe(true);
    expect(isAbout(line('Cuatro quesos', 'Pizzas veganas'))).toBe(true);
    expect(isAbout(line('Pizzetas veganas'))).toBe(true);
    expect(isAbout(line('Milanesa vegana', null, 'Con queso, al estilo pizza'))).toBe(false);
  });

  it('compares words as the catalog does', () => {
    const finds = (q: string, name: string) => lineSearches({ q, dieta: ['vegano'] }, []).isAbout({ name });
    expect(finds('postre', 'Postres')).toBe(true);
    expect(finds('waffles', 'Waffle')).toBe(true);
    expect(finds('nuez', 'Alfajor de nueces')).toBe(true);
    expect(finds('té', 'Tequeños')).toBe(false);
    // It does not read a letter alone.
    expect(finds('hamburguesa c/ queso', 'Hamburguesa con queso')).toBe(true);
    expect(finds('7 up', 'Up')).toBe(false);
  });

  it('keeps every line of a diet without words', () => {
    const line = (name: string) => ({ name });
    expect(lineSearches({ q: undefined, dieta: ['vegano'] }, []).isAbout(line('Cualquiera'))).toBe(true);
  });

  it('never asks for more than eight searches: every spelling with the commonest way first, and it says that some are missing', () => {
    const { searches, cut } = lineSearches({ q: 'pizza', dieta: ['vegetariano'] }, ['pizzas', 'pizzeta']);
    expect(searches).toHaveLength(8);
    expect(searches.slice(0, 3)).toEqual(['pizza vegetariano', 'pizzas vegetariano', 'pizzeta vegetariano']);
    expect(cut).toBe(true);
    expect(lineSearches({ q: 'pizza', dieta: ['sin-tacc'] }, ['pizzas'])).toMatchObject({ cut: false });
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
