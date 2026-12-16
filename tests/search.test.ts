import { describe, expect, it } from 'vitest';
import { activeFilters, advancedCount, effectiveSort, hasDishFilters, parseSearch, searchHref } from '@/lib/search';

describe('parseSearch', () => {
  it('keeps known values and drops the rest', () => {
    const state = parseSearch({ q: ' ramen ', orden: 'unit_price_asc', unidades: '6-11', cat: 'no-existe', rareza: '3', radio: '7', max: '-5', pagina: '999' });
    expect(state).toMatchObject({ q: 'ramen', orden: 'unit_price_asc', unidades: '6-11', rareza: '3', pagina: 50 });
    expect(state.cat).toBeUndefined();
    expect(state.radio).toBeUndefined();
    expect(state.max).toBeUndefined();
  });

  it('lets a chosen zone win over a remembered point', () => {
    const state = parseSearch({ zona: 'pocitos', lat: '-34.9', lng: '-56.15' });
    expect(state.zona).toBe('pocitos');
    expect(state.lat).toBeUndefined();
  });
});

describe('effectiveSort', () => {
  it('sorts by distance only with a point', () => {
    expect(effectiveSort(parseSearch({ orden: 'distance' }), false)).toBe('price_asc');
    expect(effectiveSort(parseSearch({}), true)).toBe('distance');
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
  it('lists applied filters with links that remove each one', () => {
    const state = parseSearch({ q: 'sushi', cocina: 'japonesa', oferta: '1' });
    const filters = activeFilters(state, undefined);
    expect(filters.map((filter) => filter.label)).toEqual(['Cocina japonesa', 'Con descuento']);
    expect(filters[0].removeHref).toBe('/buscar?q=sushi&oferta=1');
    expect(hasDishFilters(state)).toBe(true);
  });
});

describe('advancedCount', () => {
  it('counts only the filters folded behind "Filtros avanzados"', () => {
    expect(advancedCount(parseSearch({ q: 'sushi', oferta: '1', foto: '1', max: '500' }))).toBe(0);
    expect(advancedCount(parseSearch({ q: 'sushi', radio: '2', cocina: 'japonesa', min: '100' }))).toBe(3);
  });
});
