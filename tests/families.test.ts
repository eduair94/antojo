import { describe, expect, it } from 'vitest';
import { buildIndex } from '../scripts/taxonomy/build-index';
import type { DumpedProduct } from '../scripts/taxonomy/common';
import { familyTree, lostVariants, sameVariants, type Families } from '../scripts/taxonomy/family-tree';
import { redirectsForMoves } from '../scripts/taxonomy/refine';
import { hasPage, type Classification, type DishEntry } from '@/lib/taxonomy/schema';

const dish = (slug: string, name: string, vendors = 1, extra = {}) => ({ slug, name, vendors, ...extra });
const none: ReadonlySet<string> = new Set();
const label = (family: string, variant: string | null) => ({ family, variant });

describe('familyTree', () => {
  const dishes = [
    dish('empanadas', 'Empanadas', 5),
    dish('empanada-de-carne', 'Empanada de carne', 9),
    dish('empanada-de-pollo', 'Empanada de pollo', 20),
    dish('chivito', 'Chivito', 3),
  ];
  const labels: Families = {
    empanadas: label('Empanada', null),
    'empanada-de-carne': label('Empanada', 'carne'),
    'empanada-de-pollo': label('Empanadas', 'Pollo'),
    chivito: label('Chivito', null),
  };

  it('puts the variants under the base dish, most sold first, whatever the plural', () => {
    const [family, ...others] = familyTree(dishes, labels, none);
    expect(others).toEqual([]);
    expect(family.head?.slug).toBe('empanadas');
    expect(family.variants.map((variant) => variant.label)).toEqual(['Pollo', 'Carne']);
  });

  it('prefers the hand-written dish as the base, and needs three variants to do without one', () => {
    const twice = [...dishes, dish('empanada', 'Empanada', 50)];
    expect(familyTree(twice, labels, new Set(['empanadas']))[0].head?.slug).toBe('empanadas');
    const soups = ['pollo', 'cebolla', 'verduras'].map((kind) => dish(`sopa-de-${kind}`, `Sopa de ${kind}`));
    const soupLabels = Object.fromEntries(soups.map(({ slug }) => [slug, label('Sopa', slug.slice(8))]));
    expect(familyTree(soups, soupLabels, none)).toMatchObject([{ name: 'Sopa', head: undefined }]);
    expect(familyTree(soups.slice(1), soupLabels, none)).toEqual([]);
  });

  it('is one level deep: a variant with few of its own passes them on, one with several is a base dish', () => {
    const torta = [dish('torta', 'Torta'), dish('red-velvet', 'Red velvet', 5), dish('red-velvet-en-vaso', 'Red velvet en vaso')];
    const tortaLabels = { torta: label('Torta', null), 'red-velvet': label('Torta', 'Red velvet'), 'red-velvet-en-vaso': label('Red velvet', 'En vaso') };
    expect(familyTree(torta, tortaLabels, none).map(({ head, variants }) => [head?.slug, variants.map((variant) => variant.label)])).toEqual([
      ['torta', ['Red velvet', 'Red velvet, en vaso']],
    ]);

    const own = ['queso', 'papa', 'ajo'].map((kind) => dish(`red-velvet-de-${kind}`, `Red velvet de ${kind}`));
    const more = { ...tortaLabels, ...Object.fromEntries(own.map(({ slug }) => [slug, label('Red velvet', slug.slice(14))])), 'torta-de-coco': label('Torta', 'Coco') };
    const tree = familyTree([...torta, ...own, dish('torta-de-coco', 'Torta de coco')], more, none);
    expect(tree.map(({ head, variants }) => [head?.slug, variants.length])).toEqual([
      ['red-velvet', 4],
      ['torta', 1],
    ]);
  });

  it('never shows two variants with one label', () => {
    const cakes = [dish('torta', 'Torta'), dish('torta-de-zanahoria', 'Torta de zanahoria', 9), dish('carrot-cake', 'Carrot cake', 4)];
    const cakeLabels = { torta: label('Torta', null), 'torta-de-zanahoria': label('Torta', 'Zanahoria'), 'carrot-cake': label('Torta', 'Zanahoria') };
    expect(familyTree(cakes, cakeLabels, none)[0].variants.map((variant) => variant.label)).toEqual(['Zanahoria', 'Carrot cake']);
  });

  it('does not take a taste or an ingredient for a dish', () => {
    const list = ['pollo', 'cerdo', 'tofu'].map((kind) => dish(`${kind}-agridulce`, `${kind} agridulce`));
    expect(familyTree(list, Object.fromEntries(list.map(({ slug }) => [slug, label('Agridulce', slug.split('-')[0])])), none)).toEqual([]);
  });

  it('leaves drinks out', () => {
    expect(
      familyTree(
        [dish('cafe', 'Café', 9, { drinkType: 'cafe' }), dish('cafe-con-leche', 'Café con leche', 9, { drinkType: 'cafe' })],
        { 'cafe-con-leche': label('Café', 'Con leche') },
        none,
      ),
    ).toEqual([]);
  });
});

describe('sameVariants', () => {
  it('pairs names that are one variant of one family, whatever their words', () => {
    const labels = {
      cheeseburger: label('Hamburguesa', 'Queso'),
      'hamburguesa-con-queso': label('Hamburguesas', 'Con queso'),
      'pizza-de-queso': label('Pizza', 'Queso'),
      hamburguesa: label('Hamburguesa', null),
    };
    expect(sameVariants(['Hamburguesa', 'Cheeseburger', 'Pizza de queso', 'Hamburguesa con queso'], labels)).toEqual([['Cheeseburger', 'Hamburguesa con queso']]);
  });
});

describe('lostVariants', () => {
  const taco = (name: string): Classification => ({ dish: name, category: 'tacos-y-mexicana', cuisine: 'mexicana', rarity: 1 });
  const names = {
    tacos: taco('Tacos'),
    'tacos de cerdo': taco('Tacos'),
    'tacos locos': taco('Tacos'),
    'taco de pollo': taco('Tacos de pollo'),
    'taco de carne': taco('Tacos de carne'),
    'taco vegano': taco('Tacos veganos'),
  };
  const labels: Families = {
    tacos: label('Taco', null),
    'tacos-de-pollo': label('Taco', 'Pollo'),
    'tacos-de-carne': label('Taco', 'Carne'),
    'tacos-veganos': label('Taco', 'Veganos'),
  };

  it('finds the names under a base dish that say more than it, with the variants there are', () => {
    expect(lostVariants(names, labels)).toEqual([{ dish: 'Tacos', keys: ['tacos de cerdo', 'tacos locos'], variants: ['Tacos de carne', 'Tacos de pollo', 'Tacos veganos'] }]);
  });

  it('does not ask again about a name judged to stay, unless its dish changed', () => {
    expect(lostVariants(names, labels, { 'tacos locos': 'Tacos', 'tacos de cerdo': 'Burrito' })[0].keys).toEqual(['tacos de cerdo']);
  });
});

describe('buildIndex with families', () => {
  const product = (vendorId: string, name: string, price: number, extra: Partial<DumpedProduct> = {}) =>
    ({ vendorId, name, price, image: null, city: 'montevideo', section: null, description: null, ...extra }) as DumpedProduct;
  const soup = (name: string): Classification => ({ dish: name, category: 'ramen-y-sopas', cuisine: 'internacional', rarity: 1 });
  const names = { 'sopa de pollo': soup('Sopa de pollo'), 'sopa de cebolla': soup('Sopa de cebolla'), 'sopa de verduras': soup('Sopa de verduras'), sopa: soup('Sopa') };
  const products = [product('a', 'Sopa de pollo', 300), product('a', 'Sopa de cebolla', 200), product('b', 'Sopa de verduras', 100, { ownMenu: true })];
  const families: Families = {
    'sopa-de-pollo': label('Sopa', 'Pollo'),
    'sopa-de-cebolla': label('Sopa', 'Cebolla'),
    'sopa-de-verduras': label('Sopa', 'Verduras'),
    sopa: label('Sopa', null),
  };
  const build = (list: DumpedProduct[], overrides = {}, previous: DishEntry[] = [], summaries = {}) => buildIndex(list, names, summaries, overrides, {}, families, previous);

  it('gives the base dish the numbers of all its variants, each place once', () => {
    const index = build([...products, product('c', 'Sopa', 400)]);
    expect(index.find(({ slug }) => slug === 'sopa')).toMatchObject({ vendors: 1, median: 400, whole: { vendors: 3, appVendors: 2, min: 100, median: 250 } });
    expect(index.find(({ slug }) => slug === 'sopa-de-pollo')).toMatchObject({ family: 'sopa', variant: 'Pollo', vendors: 1 });
  });

  const many = [...products, ...['c', 'd', 'e'].map((place) => product(place, 'Sopa de pollo', 350))];

  it('makes the base dish when no menu uses its bare name and five places sell a variant', () => {
    const base = build(many).find(({ slug }) => slug === 'sopa')!;
    expect(base).toMatchObject({ name: 'Sopa', category: 'ramen-y-sopas', names: [], vendors: 0, whole: { vendors: 5 } });
    expect(hasPage(base)).toBe(true);
    const few = build(products);
    expect(few.map(({ slug }) => slug)).not.toContain('sopa');
    expect(few.every(({ family }) => family === undefined)).toBe(true);
  });

  it('gives a made base dish its description and its hand fixes', () => {
    const base = build(many, { sopa: { cuisine: 'uruguaya' } }, [], { sopa: 'Caldo caliente.' }).find(({ slug }) => slug === 'sopa');
    expect(base).toMatchObject({ summary: 'Caldo caliente.', cuisine: 'uruguaya' });
  });

  it('keeps the address of a made base dish when another spelling is the most used', () => {
    const before = build(many);
    const plural = { ...families, 'sopa-de-pollo': label('Sopas', 'Pollo'), 'sopa-de-cebolla': label('Sopas', 'Cebolla') };
    const after = buildIndex(many, names, {}, {}, {}, plural, before);
    expect(after.filter(({ whole }) => whole).map(({ slug, name }) => [slug, name])).toEqual([['sopa', 'Sopa']]);
  });

  it('sends a made base dish to the dish that takes its name', () => {
    const plural = { ...names, sopas: soup('Sopas') };
    const after = buildIndex([...many, product('x', 'Sopas', 300), product('y', 'Sopas', 300)], plural, {}, {}, {}, { ...families, sopas: label('Sopa', null) }, build(many));
    expect(redirectsForMoves(build(many), after).dishes).toEqual({ sopa: 'sopas' });
  });

  it('lets a hand fix move a dish to another family or out of one', () => {
    const index = build([...products, product('c', 'Sopa', 400)], { 'sopa-de-pollo': { variant: null }, 'sopa-de-cebolla': { variant: 'Cebolla gratinada' } });
    expect(index.find(({ slug }) => slug === 'sopa-de-pollo')).not.toHaveProperty('family');
    expect(index.find(({ slug }) => slug === 'sopa-de-cebolla')).toMatchObject({ family: 'sopa', variant: 'Cebolla gratinada' });
  });

  it('keeps the page of a base dish whose names all moved to its variants', () => {
    const before = build([...many, product('c', 'Sopa', 400), product('d', 'Sopa', 400)]);
    expect(redirectsForMoves(before, build(many))).toEqual({ dishes: {}, categories: {} });
  });
});
