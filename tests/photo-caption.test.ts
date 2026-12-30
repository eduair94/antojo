import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PhotoCaption, PhotoGrid, type GalleryOrder, type GalleryPhoto } from '@/components/gallery/photo-gallery';

const photo: GalleryPhoto = { src: 'https://example.com/a.jpg', alt: 'Bombón suizo', title: 'Bombón suizo', detail: '$75' };
const compare = { href: '/plato/bombon-helado', label: 'Comparar en 90 lugares' };
const place = { href: '/local/1', label: 'Ver el local y su carta' };
const app = 'https://www.pedidosya.com.uy/x';
const order: GalleryOrder = { channels: { phone: '+59826192230', whatsapp: '+59899123456', app }, vendorId: '1', name: 'Bar Uno' };
const caption = (more: Partial<GalleryPhoto> = {}, from?: GalleryOrder) =>
  renderToStaticMarkup(createElement(PhotoCaption, { photo: { ...photo, ...more }, context: 'menu:1', order: from }));
/** The link that holds the photo's name and price, if any. */
const nameLink = (html: string) => /<a [^>]*href="([^"]+)"[^>]*>(?:(?!<\/a>).)*Bombón suizo(?:(?!<\/a>).)*\$75/.exec(html)?.[1];

// Clarity, 2026-12-27: 8 of 64 search visits with a tap had one on the name or the price of an open photo, and nothing happened.
describe('caption of an open photo', () => {
  it('answers a tap on the name and the price', () => {
    expect(nameLink(caption({ compare }))).toBe(compare.href);
    expect(nameLink(caption({ place }))).toBe(place.href);
    expect(nameLink(caption({ compare, place }))).toBe(compare.href);
    expect(nameLink(caption())).toBeUndefined();
  });

  it('offers to order from the place, its own contact first and the app beside it', () => {
    const html = caption({}, order);
    expect(html).toContain('href="tel:+59826192230"');
    expect(html).toContain(`href="${app}"`);
    expect(html.indexOf('tel:')).toBeLessThan(html.indexOf(app));
    expect(html).not.toContain('wa.me');
  });

  it('has no button when no way to order is known', () => {
    expect(caption({}, { ...order, channels: {} })).not.toContain('<a ');
    expect(caption()).not.toContain('<a ');
  });
});

// Clarity, 2026-12-29: search visitors opened the photos and pressed "next" one by one, one of them 95 times.
describe('all the photos of a gallery', () => {
  const photos = Array.from({ length: 24 }, (_, index) => ({ ...photo, src: `https://example.com/${index}.jpg`, title: `Plato ${index}`, detail: `$${100 + index}` }));
  const html = renderToStaticMarkup(createElement(PhotoGrid, { photos, onPick: () => undefined }));

  it('shows each one with its name and price, as a button', () => {
    const buttons = html.split('<button').slice(1);
    expect(buttons).toHaveLength(24);
    photos.forEach(({ title, detail }, index) => {
      expect(buttons[index]).toContain(`>${title}<`);
      expect(buttons[index]).toContain(`>${detail}<`);
    });
  });

  it('asks for small pictures, as they scroll into view', () => {
    expect(html.split('loading="lazy"')).toHaveLength(25);
    expect(html).toContain('w=480');
  });
});
