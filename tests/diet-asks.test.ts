import { describe, expect, it } from 'vitest';
import { firstByDiet, fitsDiets, toAsk, withDoubts } from '@/lib/diet-fit';
import { askWords, optionsCount } from '@/lib/diet-pages';
import { askKey, askLetters, asksOf, openDiets, ruledOut, ruledOutByDish } from '@/lib/taxonomy/diet-asks';
import type { MenuWords } from '@/lib/taxonomy/diets';
import type { DietSlug } from '@/lib/taxonomy/schema';

/** What Claude would have answered for a line: every diet, unless told. */
const answered = (line: MenuWords, diets: DietSlug[] = ['vegano', 'vegetariano', 'sin-tacc']) => asksOf(line, { [askKey(line)]: askLetters(diets) });

describe('asksOf', () => {
  it('offers what Claude read in a line whose menu says nothing', () => {
    expect(answered({ name: 'Ensalada caprese', description: 'Tomate, muzzarella y albahaca' }, ['vegetariano', 'sin-tacc'])).toEqual(['vegetariano', 'sin-tacc']);
  });

  it('drops what the dish of the line leaves out', () => {
    const line = { name: 'Dulce de leche con nuez' };
    const asks = { [askKey(line)]: 'vg' };
    expect(asksOf(line, asks)).toEqual(['vegetariano', 'sin-tacc']);
    expect(asksOf(line, asks, 'Empanada de dulce de leche y nueces')).toEqual(['vegetariano']);
  });

  it('says nothing of a line Claude has not read, nor of one whose words changed since', () => {
    const asks = { [askKey({ name: 'Risotto', description: 'De hongos' })]: 'vg' };
    expect(asksOf({ name: 'Risotto', description: 'De hongos' }, asks)).toEqual(['vegetariano', 'sin-tacc']);
    expect(asksOf({ name: 'Risotto', description: 'De hongos y panceta' }, asks)).toEqual([]);
    expect(asksOf({ name: 'Risotto', section: 'Pizzas', description: 'De hongos' }, asks)).toEqual([]);
  });

  it('leaves out what the menu states: that is no question', () => {
    expect(answered({ name: 'Flan sin gluten' }, ['vegetariano', 'sin-tacc'])).toEqual(['vegetariano']);
  });

  it.each([
    ['Ensalada César', 'Lechuga, croutones y parmesano'],
    ['Ensalada', 'Verdes, crutones y aderezo'],
    ['Milanesa de soja', 'Con papas'],
    ['Papas fritas', 'No apto celíacos'],
    ['Papas fritas', 'Puede contener trazas de gluten'],
    ['Budín', 'Harina de trigo y limón'],
    ['Roll tropical', 'Kanikama, palta y mango'],
    ['Roll de salmón', 'Salmón y palta, incluye jengibre, wasabi y salsa de soja'],
    ['Poke', 'Arroz, tofu y hongos teriyaki'],
  ])('never offers as gluten free, whatever Claude said: %s / %s', (name, description) => expect(answered({ name, description })).not.toContain('sin-tacc'));

  it.each([
    ['Papas con cheddar', 'Cheddar y panceta'],
    ['Risotto', 'Con pollo'],
    ['Ensalada', 'Atún, huevo y tomate'],
  ])('never offers meat or fish as vegetarian or vegan: %s / %s', (name, description) => expect(answered({ name, description })).toEqual(['sin-tacc']));

  it('never offers cheese, egg or milk as vegan', () => {
    expect(answered({ name: 'Omelette de queso' })).toEqual(['vegetariano', 'sin-tacc']);
    expect(answered({ name: 'Dulce de leche' })).toEqual(['vegetariano', 'sin-tacc']);
  });
});

describe('a line with its photo', () => {
  const line = { name: 'Ensalada de la casa', description: 'Verdes y aderezo' };

  it('is read again with what the photo shows, and until then its words alone count', () => {
    const [words, seen] = [askKey(line), askKey({ ...line, photo: 'ensalada, tomate' })];
    expect(askKey({ ...line, photo: null })).toBe(words);
    expect(seen).not.toBe(words);
    expect(asksOf({ ...line, photo: 'ensalada, tomate' }, { [words]: 'avg' })).toEqual(['vegano', 'vegetariano', 'sin-tacc']);
    expect(asksOf({ ...line, photo: 'ensalada, tomate' }, { [words]: 'avg', [seen]: 'g' })).toEqual(['sin-tacc']);
  });

  it('is not offered for a diet its photo leaves out, whatever Claude said', () => {
    const asks = { [askKey(line)]: 'avg' };
    expect(asksOf({ ...line, photo: 'ensalada con pollo, pollo, crutones' }, asks)).toEqual([]);
    expect(asksOf({ ...line, photo: 'ensalada con queso, queso, tomate' }, asks)).toEqual(['vegetariano', 'sin-tacc']);
  });

  it('states no diet by its photo', () => {
    expect(openDiets({ ...line, photo: 'ensalada vegana sin gluten' })).toEqual(['vegano', 'vegetariano', 'sin-tacc']);
  });
});

describe('ruledOut', () => {
  it('does not take what a dish goes without, or its plant version, for the real thing', () => {
    expect(ruledOut({ name: 'Ensalada sin jamón' })).toEqual([]);
    expect(ruledOut({ name: 'Curry', description: 'Con leche de coco' })).toEqual([]);
    expect(ruledOut({ name: 'Pan', description: 'De trigo sarraceno' })).toEqual([]);
    expect(ruledOut({ name: 'Wok', description: 'Con brotes y proteína de soja' })).toEqual([]);
  });

  it('does not judge a line by the name of its section', () => {
    expect(ruledOut({ name: 'Papas fritas', section: 'Pollos y guarniciones' })).toEqual([]);
  });

  it('leaves nothing to ask about a breaded steak', () => {
    expect(openDiets({ name: 'Milanesa de carne' })).toEqual([]);
  });
});

describe('ruledOutByDish', () => {
  it('knows by the dish what a bare name does not say', () => {
    expect(ruledOutByDish({ name: 'Dulce de leche con nuez' }, 'Empanada de dulce de leche y nueces')).toContain('sin-tacc');
    expect(ruledOutByDish({ name: 'Provolone, tomate y ajo' }, 'Pizza de provolone')).toContain('sin-tacc');
    expect(ruledOutByDish({ name: 'Noisettes congeladas' }, 'Noisettes de cerdo')).toEqual(['vegano', 'vegetariano']);
  });

  it.each([
    ['Empanada de queso', 'Empanadas venezolanas', '', 'Empanada de queso'],
    ['Empanada de queso', 'Empanadas', 'Masa de maíz precocida, frita', 'Empanada de queso'],
    ['Brownie keto', 'Postres', '', 'Brownie keto'],
    ['Brownie', 'Sin harina de trigo', '', 'Brownie de chocolate'],
    ['Pan de queso', 'Salados', '', 'Pan de queso'],
    ['Matambre a la pizza', 'Parrilla', '', 'Matambre a la pizza'],
    ['Panna cotta', 'Postres', '', 'Panna cotta'],
    ['Tortilla de papas', 'Minutas', '', 'Tortilla de papas'],
  ])('lets pass what is not made of wheat: %s (%s) %s', (name, section, description, dish) => {
    expect(ruledOutByDish({ name, section, description }, dish)).not.toContain('sin-tacc');
  });
});

describe('a list by diet', () => {
  const flan = { diets: ['sin-tacc'] as DietSlug[], ask: ['vegetariano'] as DietSlug[] };

  it('takes what is stated and what is worth asking, and says which is which', () => {
    expect(fitsDiets(flan, ['vegetariano', 'sin-tacc'])).toBe(true);
    expect(fitsDiets(flan, ['vegano'])).toBe(false);
    expect(toAsk(flan, ['vegetariano', 'sin-tacc'])).toEqual(['vegetariano']);
  });

  it('shows only the doubts about the diets asked for', () => {
    expect(withDoubts(flan, ['sin-tacc'])).toEqual({ diets: ['sin-tacc'] });
    expect(withDoubts(flan, ['vegetariano'])).toEqual(flan);
    expect(withDoubts({ diets: ['vegano'] as DietSlug[] }, [])).toEqual({ diets: ['vegano'] });
  });

  it('leaves room for the doubts when many state it, and fills it when few do', () => {
    const stated = (n: number) => Array.from({ length: n }, (_, id) => ({ id, diets: ['vegano'] as DietSlug[] }));
    const asked = (n: number) => Array.from({ length: n }, (_, id) => ({ id: 100 + id, ask: ['vegano'] as DietSlug[] }));
    const kept = (list: { id: number }[]) => [list.filter(({ id }) => id < 100).length, list.filter(({ id }) => id >= 100).length];
    expect(kept(firstByDiet([...stated(20), ...asked(20)], ['vegano'], 10))).toEqual([5, 5]);
    expect(kept(firstByDiet([...asked(20), ...stated(2)], ['vegano'], 10))).toEqual([2, 8]);
    expect(kept(firstByDiet([...stated(20), ...asked(1)], ['vegano'], 10))).toEqual([9, 1]);
    expect(firstByDiet(stated(20), [], 10)).toHaveLength(10);
  });

  it('never adds up what is stated and what is worth asking', () => {
    expect(optionsCount(12, 0)).toBe('12');
    expect(optionsCount(12, 3)).toBe('12 + 3 para preguntar');
    expect(optionsCount(0, 10)).toBe('10 para preguntar');
  });

  it('names a vegan doubt once', () => {
    expect(askWords(['vegano', 'vegetariano', 'sin-tacc'])).toBe('vegano y sin gluten');
    expect(askWords(['vegetariano', 'sin-tacc'])).toBe('vegetariano y sin gluten');
  });
});
