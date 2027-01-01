import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MenuBrowser } from '@/components/vendor/menu-browser';
import { bySection, menuFavorite, menuGallery, menuTried, type MenuLine } from '@/lib/menu';
import { lineId } from '@/lib/favorites';
import { triedDishId } from '@/lib/tried';
import type { DishEntry } from '@/lib/taxonomy/schema';

const line = (id: string, name: string, more: Partial<MenuLine> = {}): MenuLine => ({ id, name, description: null, section: 'Pizzas', price: 590, ...more });

const dish = (slug: string, vendors: number, more: Partial<DishEntry> = {}) => ({ slug, name: slug, vendors, rarity: 0, ...more }) as DishEntry;

const DISHES: Record<string, DishEntry> = {
  Muzzarella: dish('muzzarella', 1268),
  // One place says just "Empanada"; the page lists the places of every variant.
  Empanada: dish('empanadas', 1, { whole: { vendors: 1022 } as DishEntry['whole'] }),
  'Coca-Cola': dish('coca-cola', 900, { drinkType: 'refrescos' as DishEntry['drinkType'] }),
  // Rare enough for a page of its own, but nobody else sells it: nothing to compare.
  'Pizza de la casa': dish('pizza-de-la-casa', 1, { rarity: 3 }),
};
const dishOf = ({ name }: { name: string }) => DISHES[name];
const compareOf = (name: string) => bySection([line('1', name)], { dishOf })[0][1][0].compare;

describe('bySection', () => {
  it('leads a line to the page of its dish, with how many places sell it', () => {
    expect(compareOf('Muzzarella')).toEqual({ href: '/plato/muzzarella', label: 'Comparar en 1.268 lugares' });
    expect(compareOf('Empanada')?.label).toBe('Comparar en 1.022 lugares');
    expect(compareOf('Coca-Cola')?.href).toBe('/bebida/coca-cola');
  });

  it('leads nowhere when there is no other place to compare with', () => {
    expect(compareOf('Pizza de la casa')).toBeNull();
    expect(compareOf('Algo sin clasificar')).toBeNull();
    expect(bySection([line('1', 'Muzzarella')])[0][1][0].compare).toBeNull();
  });
});

describe('a line to save or rate', () => {
  const [[, [pizza, own]]] = bySection([line('7', 'Muzzarella'), line('8', 'Algo sin clasificar', { price: 25, currency: 'USD' })], {
    dishOf,
    ownPrice: ({ id }) => (id === '7' ? 500 : null),
  });

  it('has the id a list of the dish gives it, and its cheapest price', () => {
    expect(menuFavorite(pizza, { seller: '12', name: 'Bar Uno', path: '/local/12' })).toMatchObject({
      id: lineId('app:12', '7'),
      kind: 'linea',
      detail: 'Bar Uno',
      href: '/local/12',
      price: 500,
    });
    expect(menuFavorite(pizza, { seller: 'carta:ChIJabc', name: 'Bar Uno', path: '/restaurante/bar-uno' }).id).toBe(lineId('carta:ChIJabc', '7'));
  });

  it('keeps no price in dollars: favorites are in pesos', () => {
    expect(menuFavorite(own, { seller: '12', name: 'Bar Uno', path: '/local/12' })).not.toHaveProperty('price');
  });

  it('marks its dish as tried only when the dish has a page', () => {
    expect(menuTried(pizza)).toEqual({ id: triedDishId('/plato/muzzarella'), name: 'muzzarella', href: '/plato/muzzarella' });
    expect(menuTried(own)).toBeUndefined();
  });
});

describe('menuGallery', () => {
  const sections = bySection([line('a', 'Muzzarella'), line('b', 'Fugazza', { image: 'https://example.com/b.jpg', price: 25, currency: 'USD' })], { dishOf });

  it('lists only the lines with a photo, each at its own index', () => {
    const { photos, photoIndex } = menuGallery(sections, 'Bar Uno');
    expect(photos.map((photo) => photo.title)).toEqual(['Fugazza']);
    expect(photoIndex.get('b')).toBe(0);
    expect(photoIndex.has('a')).toBe(false);
  });

  it('says a price in dollars in dollars', () => {
    expect(menuGallery(sections, 'Bar Uno').photos[0].detail).toBe('US$ 25');
  });
});

describe('MenuBrowser', () => {
  const html = renderToStaticMarkup(
    createElement(MenuBrowser, {
      vendorId: '1',
      vendorName: 'Bar Uno',
      sections: bySection([line('a', 'Muzzarella'), line('b', 'Coca-Cola', { image: 'https://example.com/b.jpg' }), line('c', 'Algo sin clasificar')], { dishOf }),
    }),
  );
  it('offers the faces only on the menu of one place', () => {
    const own = { vendorId: '1', vendorName: 'Bar Uno', sections: bySection([line('a', 'Muzzarella')], { dishOf }) };
    expect(html).not.toContain('Calificar o guardar');
    expect(renderToStaticMarkup(createElement(MenuBrowser, { ...own, seller: '1', path: '/local/1' }))).toContain('aria-label="Calificar o guardar Muzzarella"');
  });

  const row = (name: string) => html.split('<li').find((item) => item.includes(name)) ?? '';

  it('answers a tap on every line it can: the photo when there is one, else the dish page', () => {
    expect(row('Coca-Cola')).toContain('aria-haspopup="dialog"');
    expect(row('Coca-Cola')).toContain('after:inset-0');
    expect(row('Coca-Cola')).not.toContain('href=');
    expect(row('Muzzarella')).toContain('href="/plato/muzzarella"');
    expect(row('Algo sin clasificar')).not.toContain('href=');
  });
});
