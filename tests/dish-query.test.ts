import { describe, expect, it } from 'vitest';
import { allDishPages, allDrinkPages, getDish, getDrink } from '@/lib/dish';
import { dishQueries, familyQueries, queryWords, wordFrequency } from '@/lib/dish-query';
import { searchWords } from '@/lib/text';

describe('queryWords', () => {
  it('drops stop words, bare numbers and repeats', () => {
    expect(queryWords('pulpo a la gallega 2 pulpo')).toEqual(['pulpo', 'gallega']);
  });

  it('keeps only words the catalog can search by themselves', () => {
    expect(queryWords('una bandeja arabe para un amigo')).toEqual(['bandeja', 'arabe', 'amigo']);
    for (const word of queryWords('un una unos unas del por sin milanesa')) expect(searchWords(word)).toBe(word);
  });
});

describe('dishQueries', () => {
  // Thousands of rolls share "roll"; only this dish says "kina".
  const catalog = wordFrequency(['kina roll', 'kina', 'roll de canela', 'roll de salmon', 'roll de langostino', 'california roll', 'roll primavera', 'roll palta']);

  it('picks the word that belongs to the dish, not the broad one its name shares', () => {
    expect(dishQueries(['kina roll', 'kina'], catalog, 'roll')).toEqual(['kina']);
  });

  it('adds searches until every name is found', () => {
    const frequency = wordFrequency(['pizza muzzarella', 'pizza muzza', 'muzzarella', 'pizza comun', 'pizza napolitana', 'milanesa muzzarella']);
    const queries = dishQueries(['pizza muzzarella', 'pizza muzza', 'muzzarella'], frequency, 'pizza');
    expect(queries).toHaveLength(2);
    expect(new Set(queries)).toEqual(new Set(['muzzarella', 'muzza']));
  });

  it('stops at the most searches allowed', () => {
    const names = ['alfa', 'beta', 'gamma', 'delta', 'epsilon'];
    expect(dishQueries(names, wordFrequency(names), 'x', 3)).toHaveLength(3);
  });

  it('falls back when no name has a usable word', () => {
    expect(dishQueries(['de la', '2'], catalog, 'fallback')).toEqual(['fallback']);
  });
});

describe('familyQueries', () => {
  const kebabs = ['kebab de pollo', 'kebab de carne', 'kebab vegano', 'kebab de cordero'];
  const catalog = wordFrequency([...kebabs, 'lahmacun', 'lahmacun picante', 'lahmacun dulce', 'lahmacun con queso']);
  const spellings = ['kebap de pollo', 'kebap de carne', 'kebad de pollo', 'kebad de carne', 'qebab de pollo', 'qebab de carne'];

  it('looks for the variant many places sell under one name', () => {
    const places = new Map<string, number>([...kebabs, ...spellings].map((name) => [name, 1])).set('lahmacun', 36);
    expect(dishQueries([...places.keys()], catalog, 'kebab')).not.toContain('lahmacun');
    expect(familyQueries(places, catalog, 'kebab')).toContain('lahmacun');
  });

  it('keeps the usual searches when they find most places', () => {
    const places = new Map(kebabs.map((name) => [name, 5] as const));
    expect(familyQueries(places, catalog, 'kebab')).toEqual(dishQueries(kebabs, catalog, 'kebab'));
  });
});

describe('every dish and drink page', () => {
  it('sends only searches the catalog accepts', () => {
    const pages = [...allDishPages().map(({ slug }) => getDish(slug)), ...allDrinkPages().map(({ slug }) => getDrink(slug))].filter((dish) => dish !== undefined);
    expect(pages.length).toBeGreaterThan(5000);
    const refused = pages.filter((dish) => dish.queries.some((query) => !searchWords(query))).map((dish) => dish.slug);
    expect(refused).toEqual([]);
  });
});
