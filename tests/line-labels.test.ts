import { describe, expect, it } from 'vitest';
import { buildIndex } from '../scripts/taxonomy/build-index';
import { readLines, type DumpedProduct } from '../scripts/taxonomy/common';
import { dishOfProduct, isDishProduct, taxonomyDishes } from '@/lib/taxonomy';
import { contextKey, isPriceHeld, labelOfLine, sellerKey, type Lines } from '@/lib/taxonomy/line-labels';
import type { Classification } from '@/lib/taxonomy/schema';
import { slugify } from '@/lib/text';

const label = (dish: string | null, category: Classification['category']): Classification => ({ dish, category, cuisine: 'internacional', rarity: 1 });
const roll = label('Roll Nueva York', 'sushi');
const breakfast = label('Desayuno Nueva York', 'desayunos-y-meriendas');
const cookie = label('Cookie New York', 'panaderia');

describe('label of a line', () => {
  const line = { name: 'NEW YORK', section: 'Cookies (2 unidades)', sellers: ['7', 'carta:g7'] };

  it('comes from its section, however the menu writes it, and from nothing when nobody looked at that section', () => {
    const lines: Lines = { labels: { 'new york|cookies': cookie }, held: {} };
    expect(contextKey(line)).toBe('new york|cookies');
    expect(labelOfLine(lines, line)).toBe(cookie);
    expect(labelOfLine(lines, { ...line, section: 'Rolls' })).toBeUndefined();
    expect(labelOfLine(lines, { name: 'New York' })).toBeUndefined();
  });

  it('is the one of its place first, in any of the ids the place has', () => {
    const lines: Lines = { labels: { 'new york|cookies': cookie, [sellerKey(line, 'carta:g7')]: roll }, held: {} };
    expect(labelOfLine(lines, line)).toBe(roll);
    expect(labelOfLine(lines, { ...line, sellers: ['8'] })).toBe(cookie);
  });

  it('holds a price only while the line still says it, and only there', () => {
    const lines: Lines = { labels: {}, held: { [sellerKey(line, '7')]: 50 } };
    expect(isPriceHeld(lines, line, 50)).toBe(true);
    expect(isPriceHeld(lines, line, 450)).toBe(false);
    expect(isPriceHeld(lines, { ...line, sellers: ['8'] }, 50)).toBe(false);
  });
});

describe('index with names that are several dishes', () => {
  const product = (vendorId: string, section: string, price: number) =>
    ({ vendorId, name: 'New York', section, price, image: null, city: 'montevideo', description: null }) as DumpedProduct;
  const products = [product('1', 'Rolls', 400), product('2', 'Rolls', 420), product('3', 'Brunch', 600), product('4', 'Brunch', 620)];
  const names = { 'new york': roll };
  const lines: Lines = { labels: { 'new york|brunch': breakfast }, held: {} };
  const index = (labels: Lines) => Object.fromEntries(buildIndex(products, names, {}, {}, {}, {}, [], {}, {}, labels).map((dish) => [dish.slug, dish]));

  it('files each line under its dish and keeps the name for the one it means by itself', () => {
    const dishes = index(lines);
    expect(dishes['roll-nueva-york']).toMatchObject({ vendors: 2, median: 410, names: ['new york'], category: 'sushi' });
    expect(dishes['roll-nueva-york'].alsoNamed).toBeUndefined();
    // Its lines can still be searched for by the name, which is no proof of the dish.
    expect(dishes['desayuno-nueva-york']).toMatchObject({ vendors: 2, median: 610, names: [], alsoNamed: ['new york'], query: 'york' });
  });

  it('leaves out a line whose price is held', () => {
    const held = { [sellerKey({ name: 'New York', section: 'Rolls' }, '1')]: 400 };
    expect(index({ ...lines, held })['roll-nueva-york']).toMatchObject({ vendors: 1, min: 420 });
  });
});

describe('the committed labels', () => {
  const lines = readLines();

  it('tell a New York roll from a New York breakfast', () => {
    expect(dishOfProduct({ name: 'New York', section: 'Rolls' })?.category).toBe('sushi');
    expect(dishOfProduct({ name: 'New York', section: 'Pizzas enteras' })?.category).toBe('pizzas');
    expect(dishOfProduct({ name: 'Napolitana', section: 'Milanesas' })?.category).toBe('milanesas');
    expect(dishOfProduct({ name: 'Napolitana', section: 'Empanadas' })?.category).toBe('empanadas');
  });

  it('lead to a dish of the index, or say it is no dish', () => {
    const slugs = new Set(taxonomyDishes().map((dish) => dish.slug));
    const lost = Object.entries(lines.labels).filter(([key, { dish, category }]) => {
      const [name, section] = key.split('|');
      return dish !== null && !slugs.has(slugify(dish)) && isDishProduct({ name, section }) && category !== 'combos';
    });
    // A label of a menu that changed since is harmless; most of them must be alive.
    expect(lost.length).toBeLessThan(Object.keys(lines.labels).length / 10);
  });
});
