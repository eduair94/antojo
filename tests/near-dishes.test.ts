import { describe, expect, it } from 'vitest';
import { closestDishes, dishWords, indexDishWords } from '@/lib/near-dishes';
import { nearDishes } from '@/lib/taxonomy';

describe('dishWords', () => {
  it('keeps the words that tell one dish from another, in one form', () => {
    expect(dishWords('Tartas de Zanahoria y panceta')).toEqual(['tarta', 'zanahoria', 'panceta']);
    expect(dishWords('¿Té?')).toEqual(['te']);
  });
});

describe('closestDishes', () => {
  const index = indexDishWords(
    [
      { name: 'Asado', places: 90 },
      { name: 'Tarta de zanahoria y queso', places: 4 },
      { name: 'Tarta de panceta', places: 9 },
      { name: 'Tarta de jamón y queso', places: 60 },
      { name: 'Ravioles de nuez', places: 12 },
      { name: 'Pizza', places: 300 },
      { name: 'Té', places: 50 },
    ].map(({ name, places }) => ({ dish: name, name, places })),
  );

  it('puts first the dish that shares the most telling words', () => {
    expect(closestDishes('tarta de zanahoria', index)[0]).toBe('Tarta de zanahoria y queso');
    expect(closestDishes('tarta de panceta y ciruela', index)[0]).toBe('Tarta de panceta');
  });

  it('answers the food itself when everything else asked is unknown', () => {
    expect(closestDishes('asado con cuero del interior', index)).toEqual(['Asado']);
  });

  it('offers nothing when no dish shares enough', () => {
    expect(closestDishes('cevapi', index)).toEqual([]);
    // Here and not on the real index, which got a cocktail named "Como te quiero a vos" on 2027-01-01.
    expect(closestDishes('hoy te quiero', index)).toEqual([]);
    expect(closestDishes('un regalo original con nuez', index)).toEqual([]);
    expect(closestDishes('', index)).toEqual([]);
    expect(closestDishes('de con y', index)).toEqual([]);
  });

  it('respects the limit', () => {
    expect(closestDishes('tarta', index, 2)).toHaveLength(2);
  });
});

describe('nearDishes on the real index', () => {
  it.each([
    ['tarta de zanahoria y panceta', /zanahoria/i],
    ['pizza con palta y rúcula', /pizza/i],
    ['postre de chocolate y banana', /chocolate/i],
    ['milanesa rellena de roquefort y nuez', /milanesa/i],
    ['empanadas de cordero patagónico', /cordero/i],
  ])('%s has something close', (search, close) => {
    expect(nearDishes(search)[0]?.name).toMatch(close);
  });

  it.each(['algo dulce', 'zzzzqqq', 'cevapi'])('%s has nothing close', (search) => {
    expect(nearDishes(search)).toEqual([]);
  });
});
