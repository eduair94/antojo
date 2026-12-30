import { describe, expect, it } from 'vitest';
import { coeliacNote, dietSearches, lineDiets, statedDiets, statesDiets } from '@/lib/taxonomy/diets';

describe('statedDiets', () => {
  it('reads diets the menu states in words', () => {
    expect(statedDiets('Hamburguesa vegana de lentejas')).toEqual(['vegano', 'vegetariano']);
    expect(statedDiets('Pizza sin TACC')).toEqual(['sin-tacc']);
    expect(statedDiets('Torta apta celíacos')).toEqual(['sin-tacc']);
    expect(statedDiets('Fainá S.T.A.C.C. / sin T.A.C.C.')).toEqual(['sin-tacc']);
    expect(statedDiets('Brownie gluten-free')).toEqual(['sin-tacc']);
    expect(statedDiets('Rolls veggies (8)')).toEqual(['vegetariano']);
    expect(statedDiets('Burger plant based')).toEqual(['vegano', 'vegetariano']);
  });

  it('never guesses from ingredients', () => {
    expect(statedDiets('Coca-Cola 600 ml')).toEqual([]);
    expect(statedDiets('Ensalada de rúcula y tomate')).toEqual([]);
  });

  it.each([
    'Alfajor de maicena. No apto celíacos',
    'Tarta. No apto para celiacos.',
    'Pan. No es apto para personas celíacas',
    'Pizza. No recomendado para celíacos',
    'Torta. No es 100% apta para celíacos',
    'Pan. No es sin gluten',
  ])('does not take a denial for the diet: %s', (text) => {
    expect(statedDiets(text)).toEqual([]);
  });

  it('keeps "sin gluten" when the same line warns people with coeliac disease', () => {
    expect(statedDiets('Brownie sin gluten. No apto celíacos')).toEqual(['sin-tacc']);
  });

  it('does not take the denial of another thing for the one of the diet', () => {
    expect(statedDiets('No contiene harina de trigo, apto celíacos')).toEqual(['sin-tacc']);
    expect(statedDiets('Bowl. No incluye bebida. Vegano')).toEqual(['vegano', 'vegetariano']);
  });

  it('reads that a dish is not vegan or vegetarian', () => {
    expect(statedDiets('Salsa no vegana')).toEqual([]);
    expect(statedDiets('Ravioles. No es apto vegetarianos')).toEqual([]);
  });
});

describe('a section of the menu', () => {
  const inSection = (section: string) => lineDiets({ name: 'Medialuna', section }).diets ?? [];

  it.each([
    'Sin gluten',
    'Entradas (sin gluten)',
    'Desayuno/merienda - sin gluten',
    'Alimentos sin gluten (productos horneados y congelados)',
    'Dulces congelados - Gluten-free',
    'Celíacos',
  ])('speaks for its lines: %s', (section) => expect(inSection(section)).toEqual(['sin-tacc']));

  it.each([
    'Espacio Dulce & Sin Gluten',
    'Sin tacc o sin azúcar',
    'Hamburguesas al pan (carne o vegetarianas)',
    'Chivitos al plato (carne, pollo o vegetariano)',
    'Rolls veggie / california',
  ])('that mixes kinds says nothing of one line: %s', (section) => expect(inSection(section)).toEqual([]));

  it.each(['Entradas (veganas y vegetarianas)', 'Veganos/Vegetarianos', 'Vegetariano-Vegano', 'Vegetarian & vegan'])('of two diets promises the wider one: %s', (section) =>
    expect(inSection(section)).toEqual(['vegetariano']),
  );

  it('keeps its warning', () => {
    expect(lineDiets({ name: 'Brownie', section: 'Sin gluten (no apto celíacos)' })).toEqual({ diets: ['sin-tacc'], coeliac: 'no-apto' });
  });
});

describe('coeliacNote', () => {
  it('tells what a line says to people with coeliac disease', () => {
    expect(coeliacNote('Pizza sin gluten, apta para celíacos')).toBe('apto');
    expect(coeliacNote('Brownie sin gluten. No apto para celíacos')).toBe('no-apto');
    expect(coeliacNote('Cookie sin gluten. Puede contener trazas de gluten')).toBe('trazas');
    expect(coeliacNote('Pan sin gluten. Posible contaminación cruzada')).toBe('trazas');
    expect(coeliacNote('Pizza sin gluten')).toBeNull();
    expect(coeliacNote('Cocina exclusiva, sin contaminación cruzada')).toBeNull();
    expect(coeliacNote('Budín sin gluten. Puede contener trazas de frutos secos')).toBeNull();
    expect(coeliacNote('Budín sin gluten. Puede contener trazas de maní y trigo')).toBe('trazas');
  });

  it('goes only with a gluten-free line, and a line with nothing to say has no fields', () => {
    expect(lineDiets({ name: 'Brownie sin gluten', description: 'No apto celíacos' })).toEqual({ diets: ['sin-tacc'], coeliac: 'no-apto' });
    expect(lineDiets({ name: 'Wok vegano', description: 'No apto celíacos' })).toEqual({ diets: ['vegano', 'vegetariano'] });
    expect(lineDiets({ name: 'Milanesa' })).toEqual({});
  });
});

describe('statesDiets', () => {
  it('asks for every diet at once, in the name, the section or the description', () => {
    const line = { name: 'Pizza muzzarella', section: 'Sin gluten', description: 'Opción vegetariana' };
    expect(statesDiets(line, ['sin-tacc', 'vegetariano'])).toBe(true);
    expect(statesDiets(line, ['sin-tacc', 'vegano'])).toBe(false);
    expect(statesDiets({ name: 'Pizza', section: null, description: null }, [])).toBe(true);
  });
});

describe('dietSearches', () => {
  it('writes the diet the ways menus do, after the words typed', () => {
    expect(dietSearches(['sin-tacc'], 'pizza').slice(0, 2)).toEqual(['pizza sin gluten', 'pizza sin tacc']);
    expect(dietSearches([])).toEqual([]);
  });

  it('searches the rarest of several diets', () => {
    expect(dietSearches(['vegetariano', 'sin-tacc'])).toEqual(dietSearches(['sin-tacc']));
  });
});
