import { describe, expect, it } from 'vitest';
import { dietChoices, dietPairs, dietParam, dishDietWords } from '@/lib/diet-pages';
import { bySection, filterMenu, menuDiets, type MenuLine } from '@/lib/menu';

const line = (name: string, section: string, description: string | null = null): MenuLine => ({ id: name, name, section, description, price: 100 });
const sections = bySection([
  line('Tarta de verduras vegetariana', 'Tartas'),
  line('Tarta de jamón y queso', 'Tartas'),
  line('Pizza vegetariana sin gluten', 'Pizzas', 'No apta para celíacos'),
  line('Milanesa', 'Platos'),
]);
const names = (shown: ReturnType<typeof filterMenu>) => shown.map(([section, items]) => [section, items.map(({ name }) => name)]);

describe('the diets of a menu', () => {
  it('never counts gluten-free lines without those the menu warns about', () => {
    const items = sections.flatMap(([, lines]) => lines);
    expect(menuDiets(items).find(({ diet }) => diet === 'sin-tacc')).toEqual({ diet: 'sin-tacc', count: 1, warned: 1 });
    expect(menuDiets(items).find(({ diet }) => diet === 'vegetariano')).not.toHaveProperty('warned');
  });

  it('counts the lines that state each diet, and leaves out the diets none does', () => {
    const counts = Object.fromEntries(menuDiets(sections.flatMap(([, items]) => items)).map(({ diet, count }) => [diet, count]));
    expect(counts).toEqual({ vegetariano: 2, 'sin-tacc': 1 });
  });

  it('keeps the warning beside the diet', () => {
    expect(sections[1][1][0]).toMatchObject({ coeliac: 'no-apto' });
    expect(sections[2][1][0]).not.toHaveProperty('diets');
  });

  it('shows only the lines that state every diet chosen, without empty sections', () => {
    expect(names(filterMenu(sections, { diets: ['vegetariano'] }))).toEqual([
      ['Tartas', ['Tarta de verduras vegetariana']],
      ['Pizzas', ['Pizza vegetariana sin gluten']],
    ]);
    expect(names(filterMenu(sections, { diets: ['vegetariano', 'sin-tacc'] }))).toEqual([['Pizzas', ['Pizza vegetariana sin gluten']]]);
  });

  it('adds the words typed to the diet', () => {
    expect(names(filterMenu(sections, { diets: ['vegetariano'], text: ' TARTA ' }))).toEqual([['Tartas', ['Tarta de verduras vegetariana']]]);
    expect(filterMenu(sections, {})).toHaveLength(3);
  });
});

describe('the lines of a menu worth asking about', () => {
  const doubtful = bySection([line('Flan sin gluten', 'Postres'), line('Papas fritas', 'Guarniciones'), line('Milanesa', 'Platos')], {
    dietsOf: ({ name }) => (name === 'Papas fritas' ? { ask: ['vegetariano', 'sin-tacc'] } : name === 'Flan sin gluten' ? { diets: ['sin-tacc'], ask: ['vegetariano'] } : {}),
  });

  it('are counted apart from the ones that state it', () => {
    const items = doubtful.flatMap(([, lines]) => lines);
    expect(menuDiets(items)).toEqual([
      { diet: 'vegetariano', count: 0, ask: 2 },
      { diet: 'sin-tacc', count: 1, ask: 1 },
    ]);
  });

  it('pass the filter, each with what is left to ask about the diets chosen', () => {
    const [[, [flan]], [, [fries]]] = filterMenu(doubtful, { diets: ['sin-tacc'] });
    expect(flan).toMatchObject({ diets: ['sin-tacc'] });
    expect(flan).not.toHaveProperty('ask');
    expect(fries.ask).toEqual(['sin-tacc']);
    expect(
      filterMenu(doubtful, {})
        .flatMap(([, items]) => items)
        .filter((item) => item.ask),
    ).toEqual([]);
  });
});

describe('choosing several diets', () => {
  it('puts the chosen one first and then the one that goes with it', () => {
    expect(dietChoices(['vegetariano'])).toEqual(['vegetariano', 'sin-tacc', 'vegano']);
    expect(dietChoices(['vegano'])).toEqual(['vegano', 'sin-tacc', 'vegetariano']);
    expect(dietChoices([])[0]).toBe('sin-tacc');
  });

  it('names and links the pairs of a diet page', () => {
    expect(dietPairs('vegano').map(dishDietWords)).toEqual(['veganos y sin gluten']);
    expect(dietPairs('sin-tacc').map(dishDietWords)).toEqual(['vegetarianos y sin gluten', 'veganos y sin gluten']);
    expect(dietParam(['vegetariano', 'sin-tacc'])).toBe('?dieta=vegetariano,sin-tacc');
    expect(dietParam([])).toBe('');
    expect(dietParam(undefined)).toBe('');
  });
});
