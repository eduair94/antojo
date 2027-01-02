import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DishCard, type DishCardData } from '@/components/dish/dish-card';

const dish: DishCardData = {
  slug: 'milanesa-napolitana',
  name: 'Milanesa napolitana',
  cuisine: 'uruguaya',
  rarity: 0,
  vendors: 833,
  appVendors: 833,
  delivers: true,
  median: 790,
  photos: [],
  illustration: null,
  drinkType: null,
};

const text = (props: Parameters<typeof DishCard>[0]) => renderToStaticMarkup(createElement(DishCard, props)).replace(/<[^>]+>/g, ' ');

describe('DishCard', () => {
  it('shows the nationwide count and median', () => {
    expect(text({ dish })).toContain('833');
    expect(text({ dish })).toContain('790');
  });

  it('never shows nationwide numbers on a page about one place', () => {
    const card = text({ dish, zone: 'Pocitos', href: '/plato/milanesa-napolitana/montevideo-pocitos' });
    expect(card).toContain('Precios en Pocitos');
    expect(card).not.toContain('833');
    expect(card).not.toContain('790');
  });
});

describe('DishCard link', () => {
  it('goes to the page when its list has no quick view', () => {
    const html = renderToStaticMarkup(createElement(DishCard, { dish }));
    expect(html).toContain('href="/plato/milanesa-napolitana"');
    expect(html).not.toContain('data-preview');
  });
});
