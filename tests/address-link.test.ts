import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AddressLink } from '@/components/place/address-link';

const link = (mapUrl: string | null) => renderToStaticMarkup(createElement(AddressLink, { address: 'Capurro 123, Montevideo', mapUrl, placeId: '647955' }));

describe("a place's address", () => {
  it('opens the map on a tap, with a target a thumb can hit', () => {
    const html = link('https://www.google.com/maps?cid=1');
    expect(html).toMatch(/^<a href="https:\/\/www\.google\.com\/maps\?cid=1" target="_blank" rel="nofollow noopener"[^>]*min-h-10/);
    expect(html).toContain('Capurro 123, Montevideo');
  });

  it('is plain text when no map is known', () => {
    expect(link(null)).not.toContain('<a ');
    expect(link(null)).toContain('Capurro 123, Montevideo');
  });
});
