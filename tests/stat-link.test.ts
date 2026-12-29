import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ChipList } from '@/components/layout/chip-list';
import { Stat } from '@/components/layout/page-header';

const html = (element: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(element);

describe('the numbers of a menu', () => {
  it('lead to the menu when they have somewhere to go, and say where', () => {
    const tile = html(createElement(Stat, { label: 'Precio típico', value: '$290', link: { href: '#carta', label: 'Ver la carta' } }));
    expect(tile).toContain('href="#carta"');
    expect(tile).toContain('Ver la carta');
    expect(html(createElement(Stat, { label: 'Lugares', value: '15' }))).not.toContain('<a');
  });
});

describe('a chip to a page too thin to index', () => {
  it('asks crawlers not to follow it; the others say nothing', () => {
    const list = html(
      createElement(ChipList, {
        items: [
          { href: '/plato/tacos/salto', label: 'Salto', thin: true },
          { href: '/plato/tacos/montevideo', label: 'Montevideo' },
        ],
      }),
    );
    expect(list.match(/rel="nofollow"/g)).toHaveLength(1);
    expect(list).toMatch(/<a[^>]*(rel="nofollow"[^>]*salto|salto[^>]*rel="nofollow")/);
  });
});
