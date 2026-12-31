import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DietTags } from '@/components/dish/diet-tags';

const said = (line: Parameters<typeof DietTags>[0]['line']) =>
  renderToStaticMarkup(createElement(DietTags, { line }))
    .replace(/<svg.*?<\/svg>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

describe('DietTags', () => {
  it('says beside "Sin gluten" that the menu warns elsewhere, whatever the line promises', () => {
    expect(said({ diets: ['sin-tacc'], coeliac: 'apto', kitchen: 'clean' })).toBe('Sin gluten Dice apto celíacos');
    expect(said({ diets: ['sin-tacc'], coeliac: 'apto', kitchen: 'warns' })).toBe('Sin gluten Su carta avisa de gluten o trazas');
    expect(said({ diets: ['sin-tacc'], kitchen: 'unread' })).toBe('Sin gluten Preguntar si es apto celíacos');
  });

  it('does not say "apto" where nobody asked who warns', () => {
    expect(said({ diets: ['sin-tacc'], coeliac: 'apto' })).toBe('Sin gluten');
  });

  it("keeps the line's own warning, and says nothing of the kitchen of a line that is not gluten free", () => {
    expect(said({ diets: ['sin-tacc'], coeliac: 'trazas', kitchen: 'warns' })).toBe('Sin gluten Puede tener trazas');
    expect(said({ diets: ['vegano'], kitchen: 'warns' })).toBe('Vegano');
    expect(said({ diets: ['vegano'], ask: ['sin-tacc'], kitchen: 'warns' })).toBe('Vegano Su carta avisa de gluten o trazas Preguntar: sin gluten');
    expect(said({ ask: ['sin-tacc'], kitchen: 'unread' })).toBe('Preguntar: sin gluten');
  });
});
