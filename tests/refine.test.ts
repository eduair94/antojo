import { describe, expect, it } from 'vitest';
import { buildIndex } from '../scripts/taxonomy/build-index';
import type { DumpedProduct } from '../scripts/taxonomy/common';
import {
  aliasesFromGroups,
  canonicalDish,
  mergeComponents,
  dishSignature,
  emptyReviews,
  redirectsFor,
  redirectsForMoves,
  refineNames,
  signatureGroups,
} from '../scripts/taxonomy/refine';
import type { Classification } from '@/lib/taxonomy/schema';

const label = (dish: string | null, extra: Partial<Classification> = {}): Classification => ({ dish, category: 'empanadas', cuisine: 'uruguaya', rarity: 0, ...extra });

describe('dishSignature', () => {
  it('ignores word order, connectors and plurals', () => {
    expect(dishSignature('Empanadas de queso y cebolla')).toBe(dishSignature('Empanada de cebolla y queso'));
    expect(dishSignature('Milanesa al pan')).toBe(dishSignature('Milanesa en pan'));
    expect(dishSignature('Alfajores de maicena')).toBe(dishSignature('Alfajor de maicena'));
    expect(dishSignature('Scones de queso')).toBe(dishSignature('Scone de queso'));
  });

  it('keeps numbers and real ingredients apart', () => {
    expect(dishSignature('Hamburguesa 3 quesos')).not.toBe(dishSignature('Hamburguesa con queso'));
    expect(dishSignature('Pizza de jamón')).not.toBe(dishSignature('Pizza de jamón y morrón'));
  });

  it('tells what is served "a la pizza" from a pizza', () => {
    expect(dishSignature('Bondiola a la pizza')).not.toBe(dishSignature('Pizza de bondiola'));
    expect(dishSignature('Milanesas a la pizza')).toBe(dishSignature('Milanesa a la pizza'));
  });

  it('groups only names that share a signature', () => {
    expect(signatureGroups(['Pizza muzzarella', 'Pizza de muzzarella', 'Fainá'])).toEqual([['Pizza muzzarella', 'Pizza de muzzarella']]);
  });
});

describe('mergeComponents and aliasesFromGroups', () => {
  const usage = new Map([
    ['Lahmacun', 2],
    ['Lahmajun', 5],
    ['Lehmeyun', 1],
    ['Milanesa al pan', 86],
    ['Milanesa en pan', 95],
  ]);

  it('joins sets that share a name and keeps the most used name', () => {
    const groups = mergeComponents([
      ['Lahmacun', 'Lahmajun'],
      ['Lehmeyun', 'Lahmacun'],
    ]);
    expect(groups.map((group) => [...group].sort())).toEqual([['Lahmacun', 'Lahmajun', 'Lehmeyun']]);
    expect(aliasesFromGroups(groups, usage)).toEqual({ Lahmacun: 'Lahmajun', Lehmeyun: 'Lahmajun' });
  });

  it('never makes one of a pizza and what is served "a la pizza", whoever said so', () => {
    expect(aliasesFromGroups([['Bondiola a la pizza', 'Pizza de bondiola']], usage)).toEqual({});
    expect(canonicalDish({ 'Bondiola a la pizza': 'Pizza de bondiola' }, 'Bondiola a la pizza')).toBe('Bondiola a la pizza');
    expect(canonicalDish({ 'Milanesa pizza': 'Milanesa a la pizza' }, 'Milanesa pizza')).toBe('Milanesa a la pizza');
  });

  it('prefers the best spelled name over the most used one', () => {
    expect(aliasesFromGroups([['Lahmacun', 'Lahmajun']], usage, new Set(), new Set(['Lahmacun']))).toEqual({ Lahmajun: 'Lahmacun' });
  });

  it('keeps a protected (curated) name even when another is more used', () => {
    expect(aliasesFromGroups([['Milanesa en pan', 'Milanesa al pan']], usage, new Set(['Milanesa al pan']), new Set(['Milanesa en pan']))).toEqual({
      'Milanesa en pan': 'Milanesa al pan',
    });
  });
});

describe('refineNames and redirectsFor', () => {
  const aliases = { 'Empanadas de carne': 'Empanada de carne', 'Empanada carne': 'Empanadas de carne' };

  it('follows merge chains and stops on a cycle', () => {
    expect(canonicalDish(aliases, 'Empanada carne')).toBe('Empanada de carne');
    expect(canonicalDish({ A: 'B', B: 'A' }, 'A')).toBe('A');
  });

  it('applies review corrections before merges', () => {
    const reviews = { ...emptyReviews(), names: { 'roll de canela': label('Cinnamon roll', { category: 'panaderia' }) } };
    const names = { 'empanadas de carne': label('Empanadas de carne'), 'roll de canela': label('Roll California', { category: 'sushi' }) };
    expect(refineNames(names, aliases, reviews)).toEqual({
      'empanadas de carne': label('Empanada de carne'),
      'roll de canela': label('Cinnamon roll', { category: 'panaderia' }),
    });
  });

  it('redirects merged slugs to live ones only', () => {
    expect(redirectsFor(aliases, new Set(['empanada-de-carne']))).toEqual({ 'empanadas-de-carne': 'empanada-de-carne', 'empanada-carne': 'empanada-de-carne' });
    expect(redirectsFor(aliases, new Set())).toEqual({});
  });
});

describe('redirectsForMoves', () => {
  const dish = (slug: string, names: string[], vendors = 2, category = 'hamburguesas') => ({ slug, name: slug, names, category, vendors, rarity: 0 });
  const previous = [
    dish('big-mac', ['big mac', 'big mac doble', 'combo big mac']),
    dish('bife-de-chorizo', ['bife de chorizo', 'bife ancho'], 2, 'carnes-y-parrilla'),
    dish('mccombo', ['mccombo grande']),
    dish('milanesa-al-pan', ['milanesa al pan']),
    dish('rare-once', ['algo raro'], 1),
  ];
  const current = [
    dish('hamburguesa-big-mac', ['big mac', 'big mac doble']),
    dish('combo-hamburguesa', ['combo big mac'], 1),
    dish('bife-de-chorizo', ['bife de chorizo'], 1, 'carnes-y-parrilla'),
    dish('bife-ancho', ['bife ancho'], 3, 'carnes-y-parrilla'),
    dish('milanesa-al-pan', ['milanesa al pan']),
  ];

  it('sends a lost page to the page holding most of its names, else to its category', () => {
    expect(redirectsForMoves(previous, current)).toEqual({
      dishes: { 'big-mac': 'hamburguesa-big-mac' },
      categories: { 'bife-de-chorizo': 'carnes-y-parrilla', mccombo: 'hamburguesas' },
    });
  });

  it('keeps earlier redirects, re-aimed, and drops the ones whose slug is a page again', () => {
    const earlier = { dishes: { bigmac: 'big-mac', 'milanesa-al-pan': 'x', viejo: 'mccombo' }, categories: { 'milanesa-al-pan': 'milanesas', antiguo: 'pizzas' } };
    expect(redirectsForMoves(previous, current, earlier)).toEqual({
      dishes: { 'big-mac': 'hamburguesa-big-mac', bigmac: 'hamburguesa-big-mac' },
      categories: { 'bife-de-chorizo': 'carnes-y-parrilla', mccombo: 'hamburguesas', viejo: 'hamburguesas', antiguo: 'pizzas' },
    });
  });
});

describe('buildIndex with review verdicts', () => {
  const products = [{ vendorId: 'v1', name: 'Pho de res', price: 600, image: null, city: 'montevideo', section: null, description: null } as DumpedProduct];
  const names = { 'pho de res': label('Pho', { category: 'ramen-y-sopas', cuisine: 'china', rarity: 1 }) };

  it('uses the verdict over the per-name labels, and hand overrides over the verdict', () => {
    const verdicts = { pho: { category: 'ramen-y-sopas', cuisine: 'vietnamita', rarity: 3 } as const };
    expect(buildIndex(products, names, {}, {}, verdicts)[0]).toMatchObject({ cuisine: 'vietnamita', rarity: 3 });
    expect(buildIndex(products, names, {}, { pho: { rarity: 2 } }, verdicts)[0]).toMatchObject({ cuisine: 'vietnamita', rarity: 2 });
  });
});
