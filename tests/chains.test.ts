import { describe, expect, it } from 'vitest';
import type { Vendor } from '@/lib/catalog';
import { branchesByCity, branchLabel, chainBySlug, chainMenu, chainOf, CHAINS, menusToCompare, priceGaps, sectionName } from '@/lib/chains';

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
  it('gives each product once, at the price most branches ask, with the lowest and the highest', () => {
    const [product, ...rest] = chainMenu([[line('Combo Mega', 649)], [line('COMBO MEGA', 649)], [line('Combo Mega', 699)]]);
    expect(rest).toEqual([]);
    expect(product).toMatchObject({ price: 649, range: { lowest: 649, highest: 699 } });
  });

  it('compares list prices: a promotion in one branch is not a cheaper branch', () => {
    const [product] = chainMenu([[line('Balde 3 kg', 990)], [line('Balde 3 kg', 495, { originalPrice: 990 })]]);
    expect(product).toMatchObject({ price: 990, range: null });
  });

  it('does not take another size for a dearer branch', () => {
    expect(chainMenu([[line('Papas', 200)], [line('Papas', 200)], [line('Papas', 450)]])[0]).toMatchObject({ price: 200, range: null });
    // Two prices for one name inside a branch are two sizes.
    expect(chainMenu([[line('Café', 150), line('Café', 190)], [line('Café', 150)]])[0].range).toBeNull();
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

  it('counts the products that cost more somewhere, and finds the widest gap', () => {
    const menu = chainMenu([
      [line('Faina', 100), line('Lehmeyun', 500), line('Pascualina', 50)],
      [line('Faina', 110), line('Lehmeyun', 560), line('Pascualina', 50)],
    ]);
    expect(priceGaps(menu)).toEqual({ differ: 2, widest: { name: 'Lehmeyun', lowest: 500, highest: 560 } });
    expect(priceGaps([])).toEqual({ differ: 0, widest: null });
  });

  it('writes a section in capitals like the rest of the site', () => {
    expect(sectionName('COMBOS MOSTAZA')).toBe('Combos mostaza');
    expect(sectionName('Potes Grido')).toBe('Potes Grido');
    expect(chainBySlug('no-existe')).toBeUndefined();
  });
});
