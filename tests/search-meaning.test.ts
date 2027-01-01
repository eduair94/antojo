import { describe, expect, it } from 'vitest';
import { activeFilters, inTypedZone, parseSearch, searchBoxFields, searchesByKind, searchHref, tapDiet } from '@/lib/search';
import { searchMeaning } from '@/lib/search-meaning';
import { allDishPages, allDrinkPages } from '@/lib/dish';
import { findDishes } from '@/lib/taxonomy';
import { statedDiets } from '@/lib/taxonomy/diets';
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
    expect(searchMeaning('comida para celíacos')).toEqual({ dieta: 'sin-tacc', apto: true });
  });

  it('reads a diet written alone, and "sin gluten" after the dish', () => {
    expect(searchMeaning('vegano')).toEqual({ dieta: 'vegano' });
    expect(searchMeaning('sin gluten')).toEqual({ dieta: 'sin-tacc' });
    expect(searchMeaning('gluten free')).toEqual({ dieta: 'sin-tacc' });
    expect(searchMeaning('restaurantes vegetarianos')).toEqual({ dieta: 'vegetariano' });
    expect(searchMeaning('lugares con opciones veganas')).toEqual({ dieta: 'vegano' });
    expect(searchMeaning('opciones sin gluten')).toEqual({ dieta: 'sin-tacc' });
    expect(searchMeaning('pizza sin gluten')).toEqual({ dieta: 'sin-tacc', q: 'pizza' });
    expect(searchMeaning('torta para celíacos')).toEqual({ dieta: 'sin-tacc', apto: true, q: 'torta' });
    expect(searchMeaning('pizza sin gluten apta para celíacos')).toEqual({ dieta: 'sin-tacc', apto: true, q: 'pizza' });
    expect(searchMeaning('sin gluten y apto celíacos')).toEqual({ dieta: 'sin-tacc', apto: true });
    for (const words of ['para celíacos sin gluten', 'para celíacos y sin gluten', 'apto celíacos, sin gluten', 'sin gluten, apto celíacos'])
      expect(searchMeaning(words), words).toEqual({ dieta: 'sin-tacc', apto: true });
    expect(searchMeaning('torta apta celíacos y sin tacc')).toEqual({ dieta: 'sin-tacc', apto: true, q: 'torta' });
    expect(searchMeaning('pizza, sin gluten')).toEqual({ dieta: 'sin-tacc', q: 'pizza' });
    expect(searchMeaning('torta para celiaco sin tacc')).toEqual({ dieta: 'sin-tacc', apto: true, q: 'torta' });
    expect(parseSearch({ q: 'pizza sin tacc' })).toMatchObject({ q: 'pizza', said: 'pizza sin tacc', dieta: ['sin-tacc'], apto: false });
  });

  it.each([
    ['Sin gluten vegetariano', 'vegetariano', false],
    ['comida vegetariana sin gluten', 'vegetariano', false],
    ['opciones sin TACC y veganas', 'vegano', false],
    ['vegano, gluten free', 'vegano', false],
    ['vegetarianas y aptas para celíacos', 'vegetariano', true],
    ['para celíacos, vegano', 'vegano', true],
    ['opciones sin gluten y veganas, aptas para celíacos', 'vegano', true],
    ['para celíacos vegetariano sin TACC', 'vegetariano', true],
    ['vegetariano sin gluten y vegetariano', 'vegetariano', false],
  ])('applies both filters in "%s" just like selecting them together', (q, diet, apto) => {
    const state = parseSearch({ q });
    expect(state).toMatchObject({ q: undefined, said: q, dieta: ['sin-tacc', diet], apto });
    expect(searchHref(state)).toBe(`/buscar?dieta=sin-tacc,${diet}${apto ? '&apto=1' : ''}`);
    expect(searchHref(state)).toBe(searchHref(parseSearch({ dieta: `sin-tacc,${diet}`, apto: apto ? '1' : undefined })));
    expect(searchBoxFields(state)).toEqual({});
  });

  it('keeps a chosen filter once, handles a typed barrio and leaves dish names intact', () => {
    const q = 'sin gluten vegetariano';
    const state = inTypedZone(parseSearch({ q: q + ' en Pocitos', dieta: 'vegetariano', max: '500' }), { q, zona: 'pocitos' });
    expect(state).toMatchObject({ q: undefined, zona: 'pocitos', dieta: ['vegetariano', 'sin-tacc'] });
    expect(searchBoxFields(state)).toEqual({ max: '500', dieta: 'vegetariano' });
    expect(parseSearch({ ...searchBoxFields(state), q: 'pizza' })).toMatchObject({ q: 'pizza', max: 500, dieta: ['vegetariano'] });
    expect(searchMeaning('pizza vegana sin gluten')).toEqual({ dieta: 'sin-tacc', q: 'pizza vegana' });
    expect(searchMeaning('sin gluten pizza vegetariana')).toBeNull();
  });

  it('keeps the stricter coeliac option selected in the form when a typed diet repeats gluten free', () => {
    const q = 'sin gluten vegetariano';
    const first = parseSearch({ q, dieta: 'sin-tacc', apto: '1' });
    const hidden = searchBoxFields(first);
    expect(hidden).toEqual({ dieta: 'sin-tacc', apto: '1' });
    expect(parseSearch({ q, ...hidden })).toMatchObject({ dieta: ['sin-tacc', 'vegetariano'], apto: true });
    expect(parseSearch({ q: 'pizza', ...hidden })).toMatchObject({ dieta: ['sin-tacc'], apto: true });
  });

  it.each(['para celíacos, vegano', 'vegetariana apta para celíacos', 'torta para celíacos'])('keeps the selected restriction when editing "%s"', (q) => {
    const first = parseSearch({ q, dieta: ['sin-tacc', 'sin-tacc'], apto: '1' });
    const hidden = searchBoxFields(first);
    expect(hidden).toEqual({ dieta: 'sin-tacc', apto: '1' });
    expect(parseSearch({ ...hidden, q: 'pizza' })).toMatchObject({ q: 'pizza', dieta: ['sin-tacc'], apto: true });
    expect(parseSearch({ ...hidden, q: '' })).toMatchObject({ q: undefined, dieta: ['sin-tacc'], apto: true });
    expect(searchBoxFields(parseSearch({ q }))).toEqual({});
  });

  it('"apto celíacos" stays with gluten free, and other words typed take its place', () => {
    const typed = parseSearch({ q: 'torta para celíacos' });
    expect(typed).toMatchObject({ q: 'torta', dieta: ['sin-tacc'], apto: true });
    expect(searchBoxFields(typed)).toEqual({});
    expect(searchHref(typed)).toBe('/buscar?q=torta&dieta=sin-tacc&apto=1');
    expect(parseSearch({ dieta: 'sin-tacc', apto: '1' }).apto).toBe(true);
    expect(parseSearch({ dieta: 'vegano', apto: '1' }).apto).toBe(false);
    expect(tapDiet({ dieta: ['vegano', 'sin-tacc'], apto: true }, 'sin-tacc')).toEqual({ dieta: ['vegano'], apto: false });
    expect(tapDiet({ dieta: ['sin-tacc'], apto: true }, 'vegano')).toEqual({ dieta: ['sin-tacc', 'vegano'], apto: true });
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
      'pizza vegana',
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
    const lost = queries.filter((query) => {
      const meaning = searchMeaning(query);
      // A dish searched by its diet alone ("vegana") has no other word to keep; "pan sin gluten" keeps "pan".
      return meaning && !('dieta' in meaning && (meaning.q || statedDiets(query).includes(meaning.dieta)));
    });
    expect(lost).toEqual([]);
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
    expect(parseSearch({ q: 'comida vegana', cocina: 'china' })).toMatchObject({ cocina: ['china'], dieta: ['vegano'] });
  });

  it('does not touch a search by words', () => {
    expect(parseSearch({ q: 'milanesa', cocina: 'china' })).toMatchObject({ q: 'milanesa', said: undefined, cocina: ['china'] });
  });
});
