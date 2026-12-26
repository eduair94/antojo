import { describe, expect, it } from 'vitest';
import {
  EMPTY_FILTERS,
  activeExplorerCount,
  channelChoices,
  explorerChips,
  explorerFacets,
  explorerQuery,
  facetValues,
  filterDishes,
  matchesKinds,
  parseExplorer,
  withoutFilters,
  type ExplorerDish,
  type ExplorerFilters,
} from '@/lib/dish-filter';

const dish = (slug: string, extra: Partial<ExplorerDish>): ExplorerDish => ({
  slug,
  name: slug,
  category: 'platos-principales' as ExplorerDish['category'],
  cuisine: 'peruana' as ExplorerDish['cuisine'],
  rarity: 2,
  diets: [],
  vendors: 1,
  variants: 0,
  appVendors: 1,
  delivers: true,
  median: 500,
  illustration: null,
  photos: [],
  drinkType: null,
  ...extra,
});

/** No filter applied, plus the ones a test sets. */
const f = (extra: Partial<ExplorerFilters> = {}): ExplorerFilters => ({ ...EMPTY_FILTERS, ...extra });

const LIST = [
  dish('ceviche', { rarity: 3, vendors: 2, median: 700, photos: ['p'] }),
  dish('ramen', { cuisine: 'japonesa' as ExplorerDish['cuisine'], vendors: 9, median: 450, diets: ['vegano'] }),
  dish('bao', { cuisine: 'china' as ExplorerDish['cuisine'], vendors: 4, median: null }),
];

describe('parseExplorer / explorerQuery', () => {
  it('reads known values, drops unknown ones and writes a stable query', () => {
    const filters = parseExplorer(new URLSearchParams('cocina=peruana&rareza=9&max=600.4&foto=1&orden=precio&cat=nada'));
    expect(filters).toEqual({
      que: undefined,
      bebida: [],
      cocina: ['peruana'],
      cat: [],
      rareza: undefined,
      pedir: undefined,
      dieta: undefined,
      max: 600,
      foto: true,
      orden: 'precio',
    });
    expect(explorerQuery(filters)).toBe('cocina=peruana&max=600&orden=precio&foto=1');
    expect(explorerQuery({ foto: false })).toBe('');
  });

  it('counts what is applied', () => {
    const filters = parseExplorer(new URLSearchParams('cocina=peruana&max=600&foto=1'));
    expect(activeExplorerCount(filters)).toBe(3);
  });
});

describe('filterDishes', () => {
  it('applies every filter and the fallback order', () => {
    expect(filterDishes(LIST, f({ foto: false }), 'lugares').map((d) => d.slug)).toEqual(['ramen', 'bao', 'ceviche']);
    expect(filterDishes(LIST, f({ foto: false, rareza: '3' }), 'lugares').map((d) => d.slug)).toEqual(['ceviche']);
    expect(filterDishes(LIST, f({ foto: false, dieta: 'vegano' }), 'lugares').map((d) => d.slug)).toEqual(['ramen']);
    expect(filterDishes(LIST, f({ foto: true }), 'lugares').map((d) => d.slug)).toEqual(['ceviche']);
  });

  it('keeps unpriced dishes out of a price ceiling and last when sorting by price', () => {
    expect(filterDishes(LIST, f({ foto: false, max: 600 }), 'lugares').map((d) => d.slug)).toEqual(['ramen']);
    expect(filterDishes(LIST, f({ foto: false, orden: 'precio' }), 'lugares').map((d) => d.slug)).toEqual(['ramen', 'ceviche', 'bao']);
  });

  it('does not reorder the input list', () => {
    filterDishes(LIST, f({ foto: false, orden: 'nombre' }), 'lugares');
    expect(LIST.map((d) => d.slug)).toEqual(['ceviche', 'ramen', 'bao']);
  });
});

describe('how to get it', () => {
  const OWN = dish('bibimbap', { appVendors: 0, delivers: null });
  const PICKUP = dish('sushi', { delivers: false });

  it('keeps what somebody delivers, or what is off PedidosYa', () => {
    expect(filterDishes([...LIST, OWN, PICKUP], f({ pedir: 'delivery' }), 'lugares').map((d) => d.slug)).toEqual(['ramen', 'bao', 'ceviche']);
    expect(filterDishes([...LIST, OWN, PICKUP], f({ pedir: 'fuera' }), 'lugares').map((d) => d.slug)).toEqual(['bibimbap']);
  });

  it('goes in the link and counts as a filter in view', () => {
    const filters = parseExplorer(new URLSearchParams('pedir=fuera&rareza=3'));
    expect(explorerQuery(filters)).toBe('rareza=3&pedir=fuera');
    expect(activeExplorerCount(filters)).toBe(2);
    expect(parseExplorer(new URLSearchParams('pedir=paloma')).pedir).toBeUndefined();
  });

  it('offers only the choices that change the list', () => {
    expect(channelChoices(LIST)).toEqual([]);
    expect(channelChoices([...LIST, OWN])).toEqual(['delivery', 'fuera']);
    expect(channelChoices([...LIST, PICKUP])).toEqual(['delivery']);
  });
});

describe('explorerChips', () => {
  it('names every value chosen, and each chip takes out only its own', () => {
    const filters = parseExplorer(new URLSearchParams('que=platos&rareza=3&pedir=fuera&cocina=peruana,china&max=600&foto=1'));
    const chips = explorerChips(filters);
    expect(chips.map((chip) => chip.label)).toEqual([
      'Solo platos',
      'Exóticos',
      'Fuera de PedidosYa',
      expect.any(String),
      expect.any(String),
      expect.stringContaining('600'),
      'Con foto',
    ]);
    expect(chips.filter((chip) => chip.quick).map((chip) => chip.key)).toEqual(['que', 'rareza', 'pedir']);
    expect(chips.find((chip) => chip.key === 'cocina-peruana')?.remove).toEqual({ cocina: ['china'] });
    // Taking them all out, one by one, leaves nothing applied.
    let left = filters;
    while (explorerChips(left).length > 0) left = { ...left, ...explorerChips(left)[0].remove };
    expect(activeExplorerCount(left)).toBe(0);
  });

  it('clearing takes out every filter and keeps the order', () => {
    const cleared = withoutFilters(parseExplorer(new URLSearchParams('que=platos&rareza=3&pedir=fuera&cocina=peruana&dieta=vegano&max=600&foto=1&orden=precio')));
    expect(explorerQuery(cleared)).toBe('orden=precio');
  });

  it('says nothing for the order, which narrows nothing', () => {
    expect(explorerChips(f({ orden: 'precio' }))).toEqual([]);
  });
});

describe('explorerFacets', () => {
  it('offers a filter only when the list gives a choice', () => {
    const facets = explorerFacets(LIST);
    expect(facets).toMatchObject({ kinds: [], channels: [], categories: [], drinkTypes: [] });
    expect(facets.cuisines).toHaveLength(3);
    expect(facets.rarities).toEqual(['2', '3']);
  });

  it('leaves out what the page already fixes', () => {
    expect(explorerFacets(LIST, ['cocina', 'rareza'])).toMatchObject({ cuisines: [], rarities: [] });
  });

  it('offers dishes or drinks only on a list with both', () => {
    expect(explorerFacets([...LIST, dish('grappamiel', { drinkType: 'destilados' })]).kinds).toEqual(['platos', 'bebidas']);
    expect(explorerFacets([dish('grappamiel', { drinkType: 'destilados' })]).kinds).toEqual([]);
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
    expect(filterDishes(MIXED, f({ foto: false, que: 'platos' }), 'lugares').map((d) => d.slug)).toEqual(['ramen', 'bao', 'ceviche']);
    expect(filterDishes(MIXED, f({ foto: false, que: 'bebidas' }), 'lugares').map((d) => d.slug)).toEqual(['agua-de-jamaica', 'sake']);
    expect(filterDishes(MIXED, f({ foto: false, bebida: ['destilados'] }), 'lugares').map((d) => d.slug)).toEqual(['sake']);
  });

  it('reads and writes the kind filters', () => {
    const filters = parseExplorer(new URLSearchParams('que=bebidas&bebida=cervezas&rareza=2'));
    expect(filters).toMatchObject({ que: 'bebidas', bebida: ['cervezas'], rareza: '2' });
    expect(explorerQuery(filters)).toBe('que=bebidas&bebida=cervezas&rareza=2');
    expect(activeExplorerCount(filters)).toBe(3);
    expect(parseExplorer(new URLSearchParams('bebida=agua-bendita&que=postres'))).toMatchObject({ que: undefined, bebida: [] });
  });

  it('counts kinds of drink, leaving dishes out', () => {
    expect(facetValues(MIXED, 'drinkType')).toEqual([
      { value: 'jugos', count: 1 },
      { value: 'destilados', count: 1 },
    ]);
  });

  it('takes several kinds of drink, types of food and cuisines at once', () => {
    const LONG = [...MIXED, dish('cerveza-ipa', { drinkType: 'cervezas', vendors: 5 })];
    expect(filterDishes(LONG, f({ bebida: ['destilados', 'cervezas'] }), 'lugares').map((d) => d.slug)).toEqual(['cerveza-ipa', 'sake']);
    expect(filterDishes(LONG, f({ cocina: ['japonesa', 'china'], que: 'platos' }), 'lugares').map((d) => d.slug)).toEqual(['ramen', 'bao']);
    const filters = parseExplorer(new URLSearchParams('bebida=cervezas,vinos&bebida=jugos&cocina=nada,peruana'));
    expect(filters).toMatchObject({ bebida: ['cervezas', 'vinos', 'jugos'], cocina: ['peruana'] });
    expect(explorerQuery(filters)).toBe('bebida=cervezas,vinos,jugos&cocina=peruana');
    // A list counts as one applied filter, however many values it holds.
    expect(activeExplorerCount(filters)).toBe(2);
  });
});

describe('matchesKinds', () => {
  const pizza = { category: 'pizzas' as ExplorerDish['category'], drinkType: null };
  const beer = { category: 'bebidas-alcoholicas' as ExplorerDish['category'], drinkType: 'cervezas' as const };

  it('lets everything through when nothing is chosen', () => {
    expect(matchesKinds(pizza, [], [])).toBe(true);
    expect(matchesKinds(beer, [], [])).toBe(true);
  });

  it('keeps a dish of any chosen type of food or kind of drink', () => {
    expect(matchesKinds(pizza, ['pizzas' as ExplorerDish['category']], ['cervezas'])).toBe(true);
    expect(matchesKinds(beer, ['pizzas' as ExplorerDish['category']], ['cervezas'])).toBe(true);
    expect(matchesKinds(beer, ['pizzas' as ExplorerDish['category']], [])).toBe(false);
    expect(matchesKinds(pizza, [], ['cervezas'])).toBe(false);
  });
});
