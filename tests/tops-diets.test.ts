import { describe, expect, it } from 'vitest';
import type { DishEntry } from '@/lib/taxonomy/schema';
import { dietOfFood, isLineOf } from '@/lib/tops/carta';
import { TOP_FOODS } from '@/lib/tops/foods';
import { dishesText, madeText, optionsText } from '@/lib/tops/text';
import { rankCarta } from '../scripts/tops/carta';
import type { MenuLine } from '../scripts/tops/common';
import { DIET_SCALE, MIN_OPTIONS, baseDishes, dietMenu, dietMenuScore, isAbout, isWarned, oneByChain, rankDishes } from '../scripts/tops/diets';
import { DIET_PLACES } from '../scripts/tops/foods';

const TODAY = '2026-12-30';
const line = (name: string, extra: Partial<MenuLine> = {}): MenuLine => ({ name, vendorId: '1', placeId: null, popular: false, ...extra });
const lines = (count: number) => Array.from({ length: count }, (_, index) => line(`Plato ${'abcdefghijklmnopqrstuvwxyz'[index]}${index}`));

describe('the lines of a ranking by diet', () => {
  it('are the ones whose menu states it, and never a guess', () => {
    expect(isLineOf('sin-gluten', { name: 'Pizza sin gluten' })).toBe(true);
    expect(isLineOf('platos-sin-gluten', { name: 'Muzzarella', section: 'Pizzas sin gluten' })).toBe(true);
    expect(isLineOf('sin-gluten', { name: 'Papas fritas' })).toBe(false);
    expect(isLineOf('vegano', { name: 'Ensalada de tomate' })).toBe(false);
    expect(isLineOf('vegetariano', { name: 'Hamburguesa vegana' })).toBe(true);
    expect(isLineOf('vegano', { name: 'Hamburguesa vegetariana' })).toBe(false);
  });

  it('leave out a gluten-free line that warns people with coeliac disease', () => {
    expect(isLineOf('sin-gluten', { name: 'Brownie sin gluten', description: 'Puede contener trazas de gluten' })).toBe(false);
    expect(isLineOf('sin-gluten', { name: 'Brownie sin gluten', description: 'No apto para celíacos' })).toBe(false);
  });

  it('have both rankings of every diet on the site, each leading to the other', () => {
    for (const { slug, dishes, diet } of DIET_PLACES) {
      const [places, plates] = [slug, dishes].map((food) => TOP_FOODS.find((top) => top.food === food)!);
      expect([dietOfFood(slug), dietOfFood(dishes)]).toEqual([diet, diet]);
      expect([places.carta?.pair, plates.carta?.pair]).toEqual([plates.slug, places.slug]);
      expect([places.carta?.ranks, plates.carta?.ranks]).toEqual([undefined, 'platos']);
    }
  });
});

describe('the places of a diet', () => {
  it('have enough to choose from, or are about it', () => {
    expect(dietMenu(lines(MIN_OPTIONS - 1), false)).toBeNull();
    expect(dietMenu(lines(MIN_OPTIONS), false)).toEqual({ versions: MIN_OPTIONS, popular: false });
    expect(dietMenu([], true)).toEqual({ versions: 0, popular: false, about: true });
    expect(dietMenu([], true, true)).toEqual({ versions: 0, popular: false, about: true, unmarked: true });
  });

  it('are about it when Google or their name says so', () => {
    const seller = (name: string) => ({ entity: { id: name, name, kind: 'local' as const, placeIds: [], vendorIds: [] } });
    expect(isAbout('sin-tacc', seller('Ruby Gluten Free'), [], [], new Set())).toBe(true);
    expect(isAbout('sin-tacc', seller('Dalbertt'), [{ id: 'g', name: 'Dalbertt' }], [], new Set(['g']))).toBe(true);
    expect(isAbout('sin-tacc', seller('Café Nasazzi'), [{ id: 'n', name: 'Café Nasazzi' }], [], new Set(['g']))).toBe(false);
    // Its name on the app, which the ranking shortens; one branch among ordinary ones is not enough.
    expect(isAbout('sin-tacc', seller('Alarabi'), [], ['Alarabi - Gluten Free'], new Set())).toBe(true);
    expect(isAbout('sin-tacc', seller('Rey De La Pizza'), [], ['Rey De La Pizza - Sin Gluten', 'Rey De La Pizza - Centro'], new Set())).toBe(false);
  });

  it('are left out whole when one of their menus warns people with coeliac disease', () => {
    const entity = { id: 'x', name: 'X', kind: 'local' as const, placeIds: ['p'], vendorIds: ['1'] };
    expect(isWarned({ entity }, [], new Set(['1']))).toBe(true);
    expect(isWarned({ entity }, [{ id: 'p', vendorIds: ['2'] }], new Set(['2']))).toBe(true);
    expect(isWarned({ entity }, [{ id: 'p', vendorIds: ['2'] }], new Set(['3']))).toBe(false);
  });

  it('go by what there is to choose, and one about it goes first', () => {
    const scores = [
      { versions: 3, popular: false },
      { versions: 0, popular: false, about: true as const, unmarked: true as const },
      { versions: 10, popular: false },
      { versions: 0, popular: false, about: true as const },
      { versions: 5, popular: false, about: true as const },
    ].map(dietMenuScore);
    expect([...scores].sort((a, b) => a - b)).toEqual(scores);
    const reviews = { rating: 4.6, count: 800 };
    const ranked = rankCarta(
      [
        { entity: 'parrilla', reviews: { rating: 4.8, count: 5000 }, menu: { versions: 3, popular: false } },
        { entity: 'celiaco', reviews, menu: { versions: 12, popular: false, about: true } },
      ],
      [],
      TODAY,
      DIET_SCALE,
    );
    expect(ranked.map(({ entity }) => entity)).toEqual(['celiaco', 'parrilla']);
  });
});

const dish = (slug: string, name: string, names: string[], extra: Partial<DishEntry> = {}) => ({ slug, name, names, photos: [], ...extra }) as unknown as DishEntry;
const DISHES = [
  dish('hamburguesa', 'Hamburguesa', ['hamburguesa']),
  dish('hamburguesa-de-lentejas', 'Hamburguesa de lentejas', ['hamburguesa de lentejas'], { family: 'hamburguesa' }),
  dish('hamburguesa-vegana-de-lentejas', 'Hamburguesa vegana de lentejas', ['hamburguesa vegana de lentejas']),
  dish('pizza', 'Pizza', ['pizza']),
];

describe('the dishes of a diet', () => {
  const baseOf = baseDishes(DISHES);

  it('are counted by their base dish, also one whose family nobody wrote', () => {
    expect(['Hamburguesa', 'Hamburguesa de lentejas', 'Hamburguesa vegana de lentejas'].map((name) => baseOf(name)?.base.slug)).toEqual([
      'hamburguesa',
      'hamburguesa',
      'hamburguesa',
    ]);
    expect(baseOf('Algo que nadie clasificó')).toBeNull();
  });

  it('go by how many businesses make them, not by how many lines they write', () => {
    const seller = (id: string, ...names: string[]) => ({ id, reviews: { rating: 4.5, count: 500 }, lines: names.map((name) => line(name)) });
    const ranked = rankDishes(
      [
        seller('a', 'Hamburguesa', 'Pizza'),
        seller('b', 'Hamburguesa de lentejas', 'Pizza'),
        seller('c', 'Hamburguesa de lentejas', 'Pizza'),
        seller('d', 'Hamburguesa vegana de lentejas', 'Hamburguesa'),
      ],
      baseOf,
    );
    expect(ranked.map(({ dish: { slug }, places }) => [slug, places])).toEqual([
      ['hamburguesa', 4],
      ['pizza', 3],
    ]);
    expect(ranked[0].versions[0]).toEqual({ name: 'Hamburguesa', places: 2 });
  });

  it('are not on the list when only two places make them', () => {
    const two = ['a', 'b'].map((id) => ({ id, reviews: null, lines: [line('Pizza')] }));
    expect(rankDishes(two, baseOf)).toEqual([]);
  });
});

describe('their words', () => {
  it('say where the numbers come from', () => {
    expect(dishesText({ places: 158, reviews: 90000 }, 28)).toBe('28 platos en las cartas de 158 lugares, con 90.000 reseñas de Google Maps');
    expect(madeText({ places: 20, popular: 1 })).toBe('Lo dice la carta de 20 lugares; en 1 está entre lo más pedido');
    expect(optionsText({ versions: 26, popular: false })).toBe('26 opciones');
    expect(optionsText({ versions: 0, popular: false, about: true })).toContain('No tenemos su carta');
    expect(optionsText({ versions: 0, popular: false, about: true, unmarked: true })).toContain('Su carta no aclara');
  });
});

describe('the sellers of a dish', () => {
  it('count a chain once, with the reviews of all its branches', () => {
    const line = (vendorId: string): MenuLine => ({ name: 'Bocadito', vendorId, placeId: null, popular: false });
    const seller = (id: string, name: string, count: number) => ({ id, name, lines: [line(id)], reviews: { rating: 4, count } });
    const found = oneByChain([seller('1', 'Grido Atlántida', 100), seller('2', 'Grido', 300), seller('3', 'La Esquina', 50), seller('4', 'La Esquina', 50)]);
    expect(found.map(({ id, lines, reviews }) => [id, lines.length, reviews?.count])).toEqual([
      ['2', 2, 400],
      ['3', 1, 50],
      ['4', 1, 50],
    ]);
  });
});
