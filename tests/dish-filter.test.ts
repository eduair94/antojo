import { describe, expect, it } from 'vitest';
import { activeExplorerCount, advancedExplorerCount, explorerQuery, facetValues, filterDishes, parseExplorer, type ExplorerDish } from '@/lib/dish-filter';

const dish = (slug: string, extra: Partial<ExplorerDish>): ExplorerDish => ({
  slug,
  name: slug,
  category: 'platos-principales' as ExplorerDish['category'],
  cuisine: 'peruana' as ExplorerDish['cuisine'],
  rarity: 2,
  diets: [],
  vendors: 1,
  median: 500,
  illustration: null,
  photos: [],
  drinkType: null,
  ...extra,
});

const LIST = [
  dish('ceviche', { rarity: 3, vendors: 2, median: 700, photos: ['p'] }),
  dish('ramen', { cuisine: 'japonesa' as ExplorerDish['cuisine'], vendors: 9, median: 450, diets: ['vegano'] }),
  dish('bao', { cuisine: 'china' as ExplorerDish['cuisine'], vendors: 4, median: null }),
];

describe('parseExplorer / explorerQuery', () => {
  it('reads known values, drops unknown ones and writes a stable query', () => {
    const filters = parseExplorer(new URLSearchParams('cocina=peruana&rareza=9&max=600.4&foto=1&orden=precio&cat=nada'));
    expect(filters).toEqual({ que: undefined, bebida: undefined, cocina: 'peruana', cat: undefined, rareza: undefined, dieta: undefined, max: 600, foto: true, orden: 'precio' });
    expect(explorerQuery(filters)).toBe('cocina=peruana&max=600&orden=precio&foto=1');
    expect(explorerQuery({ foto: false })).toBe('');
  });

  it('counts advanced filters apart from the ones always in view', () => {
    const filters = parseExplorer(new URLSearchParams('cocina=peruana&max=600&foto=1'));
    expect(advancedExplorerCount(filters)).toBe(2);
    expect(activeExplorerCount(filters)).toBe(3);
  });
});

describe('filterDishes', () => {
  it('applies every filter and the fallback order', () => {
    expect(filterDishes(LIST, { foto: false }, 'lugares').map((d) => d.slug)).toEqual(['ramen', 'bao', 'ceviche']);
    expect(filterDishes(LIST, { foto: false, rareza: '3' }, 'lugares').map((d) => d.slug)).toEqual(['ceviche']);
    expect(filterDishes(LIST, { foto: false, dieta: 'vegano' }, 'lugares').map((d) => d.slug)).toEqual(['ramen']);
    expect(filterDishes(LIST, { foto: true }, 'lugares').map((d) => d.slug)).toEqual(['ceviche']);
  });

  it('keeps unpriced dishes out of a price ceiling and last when sorting by price', () => {
    expect(filterDishes(LIST, { foto: false, max: 600 }, 'lugares').map((d) => d.slug)).toEqual(['ramen']);
    expect(filterDishes(LIST, { foto: false, orden: 'precio' }, 'lugares').map((d) => d.slug)).toEqual(['ramen', 'ceviche', 'bao']);
  });

  it('does not reorder the input list', () => {
    filterDishes(LIST, { foto: false, orden: 'nombre' }, 'lugares');
    expect(LIST.map((d) => d.slug)).toEqual(['ceviche', 'ramen', 'bao']);
  });
});

describe('facetValues', () => {
  it('lists present values, most frequent first', () => {
    expect(facetValues(LIST, 'cuisine').map((f) => f.value)).toEqual(['peruana', 'japonesa', 'china']);
  });
});

describe('dishes and drinks', () => {
  const MIXED = [...LIST, dish('agua-de-jamaica', { drinkType: 'jugos', vendors: 2 }), dish('sake', { drinkType: 'destilados', vendors: 1 })];

  it('keeps only dishes, only drinks, or one kind of drink', () => {
    expect(filterDishes(MIXED, { foto: false, que: 'platos' }, 'lugares').map((d) => d.slug)).toEqual(['ramen', 'bao', 'ceviche']);
    expect(filterDishes(MIXED, { foto: false, que: 'bebidas' }, 'lugares').map((d) => d.slug)).toEqual(['agua-de-jamaica', 'sake']);
    expect(filterDishes(MIXED, { foto: false, bebida: 'destilados' }, 'lugares').map((d) => d.slug)).toEqual(['sake']);
  });

  it('reads and writes the kind filters', () => {
    const filters = parseExplorer(new URLSearchParams('que=bebidas&bebida=cervezas&rareza=2'));
    expect(filters).toMatchObject({ que: 'bebidas', bebida: 'cervezas', rareza: '2' });
    expect(explorerQuery(filters)).toBe('que=bebidas&bebida=cervezas&rareza=2');
    expect(activeExplorerCount(filters)).toBe(3);
    expect(parseExplorer(new URLSearchParams('bebida=agua-bendita&que=postres'))).toMatchObject({ que: undefined, bebida: undefined });
  });

  it('counts kinds of drink, leaving dishes out', () => {
    expect(facetValues(MIXED, 'drinkType')).toEqual([
      { value: 'jugos', count: 1 },
      { value: 'destilados', count: 1 },
    ]);
  });
});
