import { describe, expect, it } from 'vitest';
import { activeFilters, parseSearch, searchesByKind, searchHref } from '@/lib/search';
import { searchMeaning } from '@/lib/search-meaning';
import { allDishPages, allDrinkPages } from '@/lib/dish';
import { findDishes } from '@/lib/taxonomy';
import { CUISINE_SLUGS, CUISINES } from '@/lib/taxonomy/schema';

describe('searchMeaning', () => {
  it('reads "comida" or "cocina" and a cuisine as that cuisine, for every cuisine with dishes', () => {
    for (const slug of CUISINE_SLUGS) {
      const name = slug === 'arabe-y-medio-oriente' ? 'árabe' : CUISINES[slug].toLowerCase();
      for (const q of [`comida ${name}`, `cocina ${name}`, `Comida típica ${name}`]) {
        expect(searchMeaning(q), q).toEqual({ cocina: slug });
        expect(findDishes({ q }).length, `${q} as words`).toBe(0);
      }
      expect(findDishes({ cuisines: [slug] }).length, name).toBeGreaterThan(0);
    }
  });

  it('knows the other ways people write them', () => {
    const cases = {
      'cocina brasileña': 'brasilera',
      'comida chinos': 'china',
      'Comida Thai': 'tailandesa',
      'comida americana': 'estadounidense',
      'comida árabe': 'arabe-y-medio-oriente',
      'platos mexicanos': 'mexicana',
      'comida libanesa': 'arabe-y-medio-oriente',
    };
    for (const [q, cocina] of Object.entries(cases)) expect(searchMeaning(q), q).toEqual({ cocina });
  });

  it('reads a diet after "comida" or "platos"', () => {
    expect(searchMeaning('comida vegana')).toEqual({ dieta: 'vegano' });
    expect(searchMeaning('platos vegetarianos')).toEqual({ dieta: 'vegetariano' });
    expect(searchMeaning('comida sin gluten')).toEqual({ dieta: 'sin-tacc' });
    expect(searchMeaning('comida para celíacos')).toEqual({ dieta: 'sin-tacc' });
  });

  it('leaves everything else as words', () => {
    for (const q of [
      'pizza italiana',
      'china',
      'italiana',
      'mexicano',
      'nikkei',
      'comida nikkei',
      'hawaiana',
      'española',
      'griega',
      'milanesa',
      'comida casera',
      'comida',
      'vegano',
      'sin gluten',
      'plato del día',
      'cocina',
      'chinchulines',
      'indio viejo',
    ])
      expect(searchMeaning(q), q).toBeNull();
  });
});

describe('the searches the site itself links to', () => {
  it('stay words: every dish and drink page keeps its dish in "Ver en el buscador"', () => {
    const queries = [...allDishPages(), ...allDrinkPages()].map((dish) => dish.query);
    expect(queries.length).toBeGreaterThan(1_000);
    expect(queries.filter((query) => searchMeaning(query))).toEqual([]);
  });
});

describe('a search that names a cuisine or a diet', () => {
  it('becomes the filter, with its chip, and keeps what was typed for the title', () => {
    const state = parseSearch({ q: 'comida china', max: '500' });
    expect(state).toMatchObject({ q: undefined, said: 'comida china', cocina: ['china'], max: 500 });
    expect(searchesByKind(state)).toBe(true);
    expect(searchHref(state)).toBe('/buscar?max=500&cocina=china');
    expect(activeFilters(state, undefined)).toContainEqual({ key: 'cocina', label: 'Cocina china', removeHref: '/buscar?max=500' });
  });

  it('replaces the cuisine chosen before and keeps the other filters', () => {
    expect(parseSearch({ q: 'comida mexicana', cocina: 'china', foto: '1' })).toMatchObject({ cocina: ['mexicana'], foto: true });
    expect(parseSearch({ q: 'comida vegana', cocina: 'china' })).toMatchObject({ cocina: ['china'], dieta: 'vegano' });
  });

  it('does not touch a search by words', () => {
    expect(parseSearch({ q: 'milanesa', cocina: 'china' })).toMatchObject({ q: 'milanesa', said: undefined, cocina: ['china'] });
  });
});
