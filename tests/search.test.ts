import { describe, expect, it } from 'vitest';
import { activeFilters, advancedCount, effectiveSort, hasDishFilters, manyOf, parseSearch, searchesByKind, searchFields, searchHref, sortOptions, toggled } from '@/lib/search';
import { DRINK_TYPES } from '@/lib/taxonomy/schema';

describe('parseSearch', () => {
  it('reads one letter as no search words, since the catalog answers an error to it', () => {
    expect(parseSearch({ q: 'm' }).q).toBeUndefined();
    expect(parseSearch({ q: ' m ' }).q).toBeUndefined();
    expect(parseSearch({ q: 'té' }).q).toBe('té');
  });

  it('reads only symbols or skipped words as no search words, since the catalog answers an error to them', () => {
    for (const q of ['%%%', '.*[(', 'a\u0000b', '🍕🍕', 'de la', 'para', '¿?']) expect(parseSearch({ q }).q, q).toBeUndefined();
    for (const q of ['7 up', 'ñoquis', 'pan de queso', 'x2 empanadas', 'arroz sin sal', '100%']) expect(parseSearch({ q }).q, q).toBe(q);
  });

  it('caps an absurd price at a number the catalog reads', () => {
    expect(parseSearch({ min: '1e99' }).min).toBe(1_000_000);
    expect(parseSearch({ max: '350.4' }).max).toBe(350);
  });

  it('reads a price range typed the wrong way round the right way', () => {
    const state = parseSearch({ q: 'milanesa', min: '900', max: '100' });
    expect([state.min, state.max]).toEqual([100, 900]);
    expect(parseSearch({ min: '100', max: '900' })).toMatchObject({ min: 100, max: 900 });
    expect(parseSearch({ min: '900' })).toMatchObject({ min: 900, max: undefined });
  });

  it('keeps known values and drops the rest', () => {
    const state = parseSearch({ q: ' ramen ', orden: 'unit_price_asc', unidades: '6-11', cat: 'no-existe', rareza: '3', radio: '7', max: '-5', pagina: '999' });
    expect(state).toMatchObject({ q: 'ramen', orden: 'unit_price_asc', unidades: '6-11', rareza: '3', pagina: 50 });
    expect(state.cat).toEqual([]);
    expect(state.radio).toBeUndefined();
    expect(state.max).toBeUndefined();
  });

  it('reads "only places that deliver" with its chip, and keeps it in links', () => {
    const state = parseSearch({ q: 'milanesa', entrega: '1' });
    expect(state.entrega).toBe(true);
    expect(searchHref(state)).toBe('/buscar?q=milanesa&entrega=1');
    expect(activeFilters(state, undefined)).toEqual([{ key: 'entrega', label: 'Con delivery', removeHref: '/buscar?q=milanesa' }]);
    expect(parseSearch({ entrega: 'si' }).entrega).toBe(false);
  });

  it('reads a kind of drink as a dish filter, with its chip', () => {
    const state = parseSearch({ bebida: 'cervezas' });
    expect(state.bebida).toEqual(['cervezas']);
    expect(hasDishFilters(state)).toBe(true);
    expect(searchHref(state)).toBe('/buscar?bebida=cervezas');
    expect(activeFilters(state, undefined)).toEqual([{ key: 'bebida', label: 'Cervezas', removeHref: '/buscar' }]);
    expect(parseSearch({ bebida: 'agua-bendita' }).bebida).toEqual([]);
  });

  it('reads several kinds of drink, written with commas or repeated', () => {
    expect(parseSearch({ bebida: 'cervezas,vinos' }).bebida).toEqual(['cervezas', 'vinos']);
    expect(parseSearch({ bebida: ['cervezas', 'vinos,cervezas', 'nada'] }).bebida).toEqual(['cervezas', 'vinos']);
    const state = parseSearch({ q: 'pizza', bebida: 'cervezas,vinos', cat: 'pizzas' });
    expect(searchHref(state)).toBe('/buscar?q=pizza&cat=pizzas&bebida=cervezas,vinos');
    // One chip per value; removing one keeps the others.
    expect(activeFilters(state, undefined).map((filter) => [filter.label, filter.removeHref])).toEqual([
      ['Pizzas y fainá', '/buscar?q=pizza&bebida=cervezas,vinos'],
      ['Cervezas', '/buscar?q=pizza&cat=pizzas&bebida=vinos'],
      ['Vinos, espumantes y sidras', '/buscar?q=pizza&cat=pizzas&bebida=cervezas'],
    ]);
  });

  it('lets a chosen zone win over a remembered point', () => {
    const state = parseSearch({ zona: 'pocitos', lat: '-34.9', lng: '-56.15' });
    expect(state.zona).toBe('pocitos');
    expect(state.lat).toBeUndefined();
  });
});

describe('effectiveSort', () => {
  it('sorts by distance only with a point', () => {
    expect(effectiveSort(parseSearch({ q: 'ramen', orden: 'distance' }), false)).toBe('price_asc');
    expect(effectiveSort(parseSearch({ q: 'ramen' }), true)).toBe('distance');
  });

  it('lists the newest lines when nothing was typed', () => {
    expect(effectiveSort(parseSearch({}), false)).toBe('newest');
    expect(effectiveSort(parseSearch({}), true)).toBe('newest');
    expect(effectiveSort(parseSearch({ orden: 'price_asc' }), true)).toBe('price_asc');
  });
});

describe('searchHref', () => {
  it('serializes the state and resets the page', () => {
    const state = parseSearch({ q: 'empanadas', unidades: '12+', foto: '1', pagina: '3' });
    expect(searchHref(state)).toBe('/buscar?q=empanadas&unidades=12%2B&foto=1');
    expect(searchHref(state, { pagina: 4 })).toContain('pagina=4');
    expect(searchHref(state, { foto: false })).toBe('/buscar?q=empanadas&unidades=12%2B');
  });
});

describe('activeFilters', () => {
  it('keeps the card discount in the address and offers to take it off', () => {
    const state = parseSearch({ q: 'pizza', tarjeta: '1' });
    expect(searchHref(state)).toBe('/buscar?q=pizza&tarjeta=1');
    expect(activeFilters(state, undefined)).toEqual([{ key: 'tarjeta', label: 'Descuento con tarjeta', removeHref: '/buscar?q=pizza' }]);
  });

  it('lists applied filters with links that remove each one', () => {
    const state = parseSearch({ q: 'sushi', cocina: 'japonesa', oferta: '1' });
    const filters = activeFilters(state, undefined);
    expect(filters.map((filter) => filter.label)).toEqual(['Cocina japonesa', 'Con descuento']);
    expect(filters[0].removeHref).toBe('/buscar?q=sushi&oferta=1');
    expect(hasDishFilters(state)).toBe(true);
  });
});

describe('advancedCount', () => {
  it('counts only the filters folded behind "Más filtros"', () => {
    expect(advancedCount(parseSearch({ q: 'sushi', oferta: '1', foto: '1', max: '500', cocina: 'japonesa', min: '100' }))).toBe(0);
    expect(advancedCount(parseSearch({ q: 'sushi', radio: '2', unidades: '12+', dieta: 'vegano' }))).toBe(2);
  });
});

describe('manyOf / toggled', () => {
  it('keeps known values once, in order', () => {
    expect(manyOf(' vinos , cervezas,vinos,,x', DRINK_TYPES)).toEqual(['vinos', 'cervezas']);
    expect(manyOf(undefined, DRINK_TYPES)).toEqual([]);
    expect(manyOf(null, DRINK_TYPES)).toEqual([]);
  });

  it('adds a missing value and removes a present one', () => {
    expect(toggled(['vinos'], 'cervezas')).toEqual(['vinos', 'cervezas']);
    expect(toggled(['vinos', 'cervezas'], 'vinos')).toEqual(['cervezas']);
  });
});

describe('searchesByKind', () => {
  it('reads dishes by type only when there are no words to search', () => {
    expect(searchesByKind(parseSearch({ cat: 'pizzas' }))).toBe(true);
    expect(searchesByKind(parseSearch({ bebida: 'cervezas,vinos' }))).toBe(true);
    expect(searchesByKind(parseSearch({ cocina: 'japonesa' }))).toBe(true);
    expect(searchesByKind(parseSearch({ rareza: '3' }))).toBe(true);
    expect(searchesByKind(parseSearch({ q: 'pizza', cat: 'pizzas' }))).toBe(false);
    // A diet is a word of the menu's line, not a kind of dish: its lines are searched.
    expect(searchesByKind(parseSearch({ dieta: 'vegano' }))).toBe(false);
    expect(searchesByKind(parseSearch({ directo: '1' }))).toBe(false);
    expect(searchesByKind(parseSearch({ tarjeta: '1' }))).toBe(false);
    expect(searchesByKind(parseSearch({}))).toBe(false);
  });
});

describe('searchFields', () => {
  it('gives the hidden fields of a form: every filter, without the one the form sets', () => {
    const state = parseSearch({ q: 'pizza', orden: 'price_desc', bebida: 'cervezas,vinos', oferta: '1', max: '500', pagina: '3' });
    expect(searchFields(state, { orden: undefined })).toEqual({ q: 'pizza', max: '500', bebida: 'cervezas,vinos', oferta: '1' });
    expect(searchFields(state, { q: undefined })).toMatchObject({ orden: 'price_desc' });
    expect(searchFields(parseSearch({}))).toEqual({});
  });
});

describe('sortOptions', () => {
  it('offers the nearest first only with a point, and always the order in use', () => {
    const values = (hasPoint: boolean) => sortOptions(hasPoint).map((option) => option.value);
    expect(values(false)).not.toContain('distance');
    expect(values(true)).toContain('distance');
    for (const hasPoint of [false, true])
      for (const params of [{}, { q: 'pizza' }, { orden: 'distance' }]) expect(values(hasPoint)).toContain(effectiveSort(parseSearch(params), hasPoint));
  });
});

describe('the results on a map (vista=mapa)', () => {
  const state = parseSearch({ q: 'chivito', max: '500', vista: 'mapa', pagina: '3' });

  it('stays in every link made from it, and a filter does not leave the map', () => {
    expect(state.vista).toBe('mapa');
    expect(searchHref(state, { max: undefined })).toContain('vista=mapa');
    expect(searchFields(state)).toMatchObject({ vista: 'mapa' });
    expect(searchHref(state, { vista: undefined })).not.toContain('vista');
  });

  it('is no filter: no chip of its own', () => {
    expect(activeFilters(state, undefined).map(({ key }) => key)).toEqual(['max']);
    expect(parseSearch({ vista: 'globo' }).vista).toBeUndefined();
  });

  it('names a point reached by moving the map for what it is', () => {
    const at = { lat: '-34.9', lng: '-56.1', q: 'chivito' };
    expect(activeFilters(parseSearch({ ...at, vista: 'mapa' }), undefined)[0].label).toBe('Zona del mapa');
    expect(activeFilters(parseSearch(at), undefined)[0].label).toBe('Cerca tuyo');
  });

  it('takes the radius off with the zone of the map it came with', () => {
    const [zone] = activeFilters(parseSearch({ q: 'chivito', lat: '-34.9', lng: '-56.1', radio: '5', vista: 'mapa' }), undefined);
    expect(zone.removeHref).toBe('/buscar?q=chivito&vista=mapa');
  });
});
