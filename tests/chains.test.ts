import { describe, expect, it } from 'vitest';
import type { MenuItem } from '@/components/vendor/menu-browser';
import type { Vendor } from '@/lib/catalog';
import { branchesByCity, branchLabel, chainBySlug, chainMenu, chainOf, CHAINS, classicLines, menusToCompare, priceGaps, sectionName } from '@/lib/chains';
import { shownPrice } from '@/lib/menu';

const line = (name: string, price: number, more: Partial<{ originalPrice: number; section: string; image: string; units: number }> = {}) => ({
  id: `${name}-${price}`,
  name,
  description: null,
  section: 'Carta',
  price,
  originalPrice: null,
  image: null,
  units: null,
  unitPrice: null,
  ...more,
});
const branch = (id: string, city: string, menuObservedAt: string, menuProducts = 10) => ({ id, city, menuObservedAt, menuProducts, name: `Grido ${id}` }) as Vendor;

describe('chains', () => {
  // Names as the delivery app writes them, 2026-12-24.
  it('knows its branches however the app spells them', () => {
    const names: Record<string, string> = {
      'Grido Helado Punta Del Este - 5595': 'grido',
      "McDonald's. - Benito Blanco": 'mcdonalds',
      'Lucciano´s Pocitos': 'luccianos',
      "Lucciano's Punta Del Este": 'luccianos',
      'Noah´s Green Kitchen - Carrasco': 'noahs',
      'Heladería La Cigale Cordón': 'la-cigale',
      'Heladeria La Cigale - Carrasco': 'la-cigale',
      'Pizzería Rodelú': 'rodelu',
      'Pizzeria Rodelu Prado': 'rodelu',
      'Milanga Mia - Buceo': 'milanga-mia',
      'Freddo- Prado': 'freddo',
      'Mostaza - Punta Carretas': 'mostaza',
      'Pagnifique 304': 'pagnifique',
    };
    for (const [name, slug] of Object.entries(names)) expect(chainOf(name)?.slug, name).toBe(slug);
  });

  // Names on Google Maps, 2026-12-29: a place's page links to its chain.
  it('knows its branches as Google Maps writes them', () => {
    const names: Record<string, string> = {
      'Rodelu Pocitos': 'rodelu',
      'RODELU CAR ONE CENTER': 'rodelu',
      'Empanadas Mafalda Buceo': 'mafalda-empanadas',
      'Chivitos Lo de Pepe': 'lo-de-pepe',
      'Restaurante Lo de Pepe': 'lo-de-pepe',
      'Grido helado': 'grido',
    };
    for (const [name, slug] of Object.entries(names)) expect(chainOf(name)?.slug, name).toBe(slug);
    for (const name of ['Lo de Pepe Ramos Generales', 'Factureria Rodelu', 'Comidas Mafalda', 'Pizzas Mafaldas']) expect(chainOf(name), name).toBeUndefined();
  });

  it('leaves out other places and the other menus of the same doors', () => {
    for (const name of [
      'Smash Burger Kingdom',
      'Mostaza Liviano- Tres Cruces',
      'Mostaza Café & Postres - Aventura',
      'Mc Café Portones',
      'Milanga Club Parque',
      'Pagnifique Resto 304',
      'Calentitas Empanadas',
      null,
    ])
      expect(chainOf(name), String(name)).toBeUndefined();
  });

  it('has one page per slug', () => {
    expect(new Set(CHAINS.map(({ slug }) => slug)).size).toBe(CHAINS.length);
  });

  it('names a branch by what tells it apart', () => {
    const label = (name: string) => branchLabel(chainOf(name)!, name);
    expect(label('Grido - Pocitos - 5274')).toBe('Pocitos');
    expect(label('Grido Herrera, La Blanqueada.')).toBe('Herrera, La Blanqueada');
    expect(label('Sbarro - Ruta 101')).toBe('Ruta 101');
    expect(label("Domino's Pizza - Cordón")).toBe('Cordón');
    expect(label('Pagnifique 304')).toBeNull();
    expect(label('Donut City')).toBeNull();
  });
});

describe('the menus compared', () => {
  it('go one per city first, the latest read of each, and never an empty one', () => {
    const branches = [branch('a', 'montevideo', '2026-12-20'), branch('b', 'montevideo', '2026-12-23'), branch('c', 'salto', '2026-12-19'), branch('d', 'minas', '2026-12-24', 0)];
    expect(menusToCompare(branches, 2).map(({ id }) => id)).toEqual(['b', 'c']);
    expect(menusToCompare(branches, 8).map(({ id }) => id)).toEqual(['b', 'c', 'a']);
  });

  it('list the branches of the biggest city first', () => {
    expect(branchesByCity([branch('c', 'salto', ''), branch('b', 'montevideo', ''), branch('a', 'montevideo', '')]).map(({ id }) => id)).toEqual(['a', 'b', 'c']);
  });
});

describe('the menu of a chain', () => {
  it('gives each product once: its price, or the lowest and the highest when branches differ', () => {
    expect(chainMenu([[line('Combo Mega', 649)], [line('COMBO MEGA', 649)]])).toEqual([expect.objectContaining({ price: 649, range: null, differs: false })]);
    // La Pasiva, 2026-12-24: every branch sets its own price, and no figure speaks for all of them.
    const [chivito, ...rest] = chainMenu([1340, 928, 1060, 1015].map((price) => [line('Chivito canadiense al plato', price)]));
    expect(rest).toEqual([]);
    expect(chivito).toMatchObject({ range: { lowest: 928, highest: 1340 }, differs: true });
    expect(shownPrice(chivito as MenuItem)).toBe('$928 a $1.340');
  });

  it('hides no price, however far from the rest', () => {
    const [olimpico] = chainMenu([260, 367, 368, 380, 435, 494, 530].map((price) => [line('Sándwich olímpico', price)]));
    expect(olimpico.range).toEqual({ lowest: 260, highest: 530 });
  });

  it('compares list prices: a promotion in one branch is not a cheaper branch', () => {
    const [product] = chainMenu([[line('Balde 3 kg', 990)], [line('Balde 3 kg', 495, { originalPrice: 990 })]]);
    expect(product).toMatchObject({ price: 990, range: null });
  });

  it('shows both sizes of a name one branch lists twice, but not as a difference between branches', () => {
    const [cafe] = chainMenu([[line('Café', 150), line('Café', 190)], [line('Café', 150)]]);
    expect(cafe).toMatchObject({ range: { lowest: 150, highest: 190 }, differs: false });
  });

  it('joins a section that branches write several ways', () => {
    const accented = [line('Olímpico', 1, { section: 'Sándwiches' }), line('Caliente', 1, { section: 'Sándwiches' })];
    const capitals = [line('Primavera', 1, { section: 'SANDWICHES' }), line('Olímpico', 1, { section: 'SANDWICHES' })];
    const menu = chainMenu([accented, accented, capitals, capitals]);
    expect(menu.map(({ name, section }) => [name, section])).toEqual([
      ['Olímpico', 'Sándwiches'],
      ['Caliente', 'Sándwiches'],
      ['Primavera', 'Sándwiches'],
    ]);
  });

  it('leaves out what a single branch sells, unless only one menu was read', () => {
    expect(chainMenu([[line('Faina', 1), line('Lehmeyun', 1)], [line('Faina', 1)]]).map(({ name }) => name)).toEqual(['Faina']);
    expect(chainMenu([[line('Faina', 1), line('Lehmeyun', 1)], []]).map(({ name }) => name)).toEqual(['Faina', 'Lehmeyun']);
    expect(chainMenu([])).toEqual([]);
  });

  it('takes the photo of whichever branch has one, and the price per piece from the price shown', () => {
    const [product] = chainMenu([
      [line('Bombón x8', 415, { units: 8 }), line('X', 1)],
      [line('Bombón x8', 415, { units: 8, image: 'https://a.test/b.jpg' }), line('X', 1)],
    ]);
    expect(product).toMatchObject({ image: 'https://a.test/b.jpg', unitPrice: 415 / 8 });
  });

  it('counts the products that cost more somewhere, and gives an example', () => {
    const menu = chainMenu([
      [line('Faina', 100), line('Lehmeyun', 500), line('Pascualina', 50)],
      [line('Faina', 110), line('Lehmeyun', 560), line('Pascualina', 50)],
    ]);
    expect(priceGaps(menu)).toEqual({ differ: 2, example: { name: 'Lehmeyun', lowest: 500, highest: 560 } });
    expect(priceGaps([])).toEqual({ differ: 0, example: null });
  });

  it('puts the classics first, in the order people ask for them, and leaves out what the menu no longer has', () => {
    const chain = { classics: ['Helado 1 kg', 'Helado 1/2 kg', 'Bombón escocés (unidad)', 'Balde 5 kg'] };
    const menu = [line('BOMBON ESCOCES (UNIDAD)', 85), line('Helado 1/2 Kg', 340), line('Helado 1/4 Kg', 210), line('Helado 1 kg', 610)];
    expect(classicLines(chain, menu).map(({ price }) => price)).toEqual([610, 340, 85]);
    expect(classicLines(chain, menu.slice(1))).toEqual([]);
    expect(classicLines({}, menu)).toEqual([]);
  });

  it('writes a section in capitals like the rest of the site', () => {
    expect(sectionName('COMBOS MOSTAZA')).toBe('Combos mostaza');
    expect(sectionName('Potes Grido')).toBe('Potes Grido');
    expect(sectionName('PREFIERO COMPARTIR DESDE 20% OFF')).toBe('Prefiero compartir');
    expect(sectionName('Prefiero Compartir desde 20%off')).toBe('Prefiero Compartir');
    expect(chainBySlug('no-existe')).toBeUndefined();
  });
});
