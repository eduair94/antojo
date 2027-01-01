import { describe, expect, it } from 'vitest';
import type { DumpedProduct } from '../scripts/taxonomy/common';
import type { Families } from '../scripts/taxonomy/family-tree';
import { ambiguousNames, pendingContexts, REPORTED, settle } from '../scripts/taxonomy/line-contexts';
import { emptyLines } from '@/lib/taxonomy/line-labels';
import type { Classification } from '@/lib/taxonomy/schema';

const label = (dish: string, category: Classification['category']): Classification => ({ dish, category, cuisine: 'internacional', rarity: 1 });
const product = (vendorId: string, name: string, section: string | null, description: string | null = null) => ({ vendorId, name, section, description }) as DumpedProduct;
const breakfast = label('New York', 'desayunos-y-meriendas');
const roll = label('Roll Nueva York', 'sushi');
const pizza = label('Pizza New York', 'pizzas');
const family = (name: string, size: number): Families => Object.fromEntries(Array.from({ length: size }, (_, i) => [`${name}-${i}`, { family: name, variant: String(i) }]));
const families = { ...family('Empanada', 9), ...family('New York roll', 2) };

const sold = [
  ...['1', '2', '3', '4'].map((vendor) => product(vendor, 'New York', 'Rolls')),
  product('5', 'New York', 'Pizzas'),
  product('6', 'New York', 'Brunch', 'bagel, huevos'),
  product('7', 'New York', 'Promos', 'salmón y palta'),
  product('8', 'New York', null),
];

describe('names to ask about', () => {
  it('are those under several sections, each section once and each place of a section that says nothing', () => {
    const [entry, ...rest] = ambiguousNames(sold, { 'new york': breakfast }, families);
    expect(rest).toEqual([]);
    expect(entry.contexts.map(({ key, products, plain }) => [key, products.length, plain])).toEqual([
      ['new york|rolls', 4, false],
      ['new york|pizzas', 1, false],
      ['new york|brunch', 1, false],
      ['new york|promos|7', 1, false],
      // No section and no description: there is nothing to read.
      ['new york||8', 1, true],
    ]);
  });

  it('are not those that say what they are, nor the sections that do', () => {
    const empanada = label('Empanada de carne', 'empanadas');
    const named = [product('1', 'Empanada de carne', 'Promos', 'x'), product('2', 'Empanada de carne', 'Entradas')];
    expect(ambiguousNames(named, { 'empanada de carne': empanada }, families)).toEqual([]);
    const [entry] = ambiguousNames([product('1', 'Carne', 'Empanadas'), product('2', 'Carne', 'Tartas')], { carne: empanada }, families);
    expect(entry.contexts.map(({ key, plain }) => [key, plain])).toEqual([
      ['carne|empanadas', true],
      ['carne|tartas', false],
    ]);
  });

  it('are asked once, until the name means another dish', () => {
    const [entry] = ambiguousNames(sold, { 'new york': breakfast }, families);
    const left = (checked: Record<string, string>) => pendingContexts(entry, { labels: { 'new york|rolls': roll }, held: {} }, checked).map(({ key }) => key);
    expect(left({})).toEqual(['new york|pizzas', 'new york|brunch', 'new york|promos|7']);
    expect(left({ 'new york|brunch': 'new york', 'new york|pizzas': 'pizza new york' })).toEqual(['new york|pizzas', 'new york|promos|7']);
  });
});

describe('what the answers settle', () => {
  const [entry] = ambiguousNames(sold, { 'new york': breakfast }, families);

  it('the name is what most places sell under it, and only the other sections keep a label', () => {
    const { label: name, labels } = settle(
      entry,
      new Map([
        ['new york|rolls', roll],
        ['new york|promos|7', roll],
        ['new york|pizzas', pizza],
      ]),
      emptyLines(),
    );
    expect(name).toBe(roll);
    expect(labels).toEqual({ 'new york|rolls': null, 'new york|promos|7': null, 'new york|pizzas': pizza, 'new york|brunch': breakfast });
  });

  it('a tie between single places changes nothing of the name', () => {
    const [tie] = ambiguousNames([product('1', 'Pituca', 'Pizzas'), product('2', 'Pituca', 'Cervezas')], { pituca: label('Pituca', 'combos') }, families);
    const beer = label('Cerveza IPA', 'bebidas-alcoholicas');
    const { label: name, labels } = settle(
      tie,
      new Map([
        ['pituca|pizzas', pizza],
        ['pituca|cervezas', beer],
      ]),
      emptyLines(),
    );
    expect(name.dish).toBe('Pituca');
    expect(labels).toEqual({ 'pituca|pizzas': pizza, 'pituca|cervezas': beer });
  });

  it('a line with nothing but its name follows the name', () => {
    const pinned = { labels: { 'new york||8': breakfast }, held: {} };
    expect(settle(entry, new Map([['new york|rolls', roll]]), pinned)).toMatchObject({ label: roll, labels: { 'new york||8': null } });
  });

  it('never touches what a report corrected', () => {
    const lines = { labels: { 'new york|brunch': { ...pizza, by: REPORTED } }, held: {} };
    expect(settle(entry, new Map(), lines).labels).not.toHaveProperty('new york|brunch');
  });
});
