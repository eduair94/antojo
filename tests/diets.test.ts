import { describe, expect, it } from 'vitest';
import { statedDiets } from '@/lib/taxonomy/diets';

describe('statedDiets', () => {
  it('reads diets the menu states in words', () => {
    expect(statedDiets('Hamburguesa vegana de lentejas')).toEqual(['vegano', 'vegetariano']);
    expect(statedDiets('Pizza sin TACC')).toEqual(['sin-tacc']);
    expect(statedDiets('Torta apta celíacos')).toEqual(['sin-tacc']);
  });

  it('never guesses from ingredients', () => {
    expect(statedDiets('Coca-Cola 600 ml')).toEqual([]);
    expect(statedDiets('Ensalada de rúcula y tomate')).toEqual([]);
  });
});
