import { describe, expect, it } from 'vitest';
import { perUnit, readingDates, thumbnail } from '@/lib/format';

describe('perUnit', () => {
  it('is empty for single items', () => {
    expect(perUnit({ units: 1, unitPrice: 100, price: 100 })).toBeNull();
    expect(perUnit({ units: null, price: 100 })).toBeNull();
  });

  it('shows pieces and the price of each', () => {
    expect(perUnit({ units: 6, unitPrice: 100, price: 600 })).toMatch(/^x6 · \$\s?100 c\/u$/);
  });

  it('computes the unit price when the catalog does not send it', () => {
    expect(perUnit({ units: 12, price: 1200 })).toMatch(/^x12 · \$\s?100 c\/u$/);
  });
});

describe('thumbnail', () => {
  it('asks the menu CDN for a sized image, keeping existing parameters', () => {
    const url = new URL(thumbnail('https://pedidosya.dhmedia.io/image/pedidosya/products/a.jpg?quality=90', 160));
    expect(url.searchParams.get('width')).toBeTruthy();
    expect(url.searchParams.get('quality')).toBe('75');
  });

  it('resizes restaurant-site photos through the image proxy, falling back to the original', () => {
    const url = new URL(thumbnail('https://resto.uy/fotos/muzza.jpg?v=2', 160));
    expect(url.origin).toBe('https://wsrv.nl');
    expect(url.searchParams.get('url')).toBe('https://resto.uy/fotos/muzza.jpg?v=2');
    expect(url.searchParams.get('w')).toBe('320');
    expect(url.searchParams.get('default')).toBe('1');
  });

  it('leaves local paths and plain-http URLs alone', () => {
    expect(thumbnail('/platos/ramen.webp', 160)).toBe('/platos/ramen.webp');
    expect(thumbnail('http://example.com/a.jpg', 160)).toBe('http://example.com/a.jpg');
  });
});

describe('readingDates', () => {
  it('uses months, and days when both readings fall in the same month', () => {
    expect(readingDates('2022-07-10T12:00:00Z', '2026-12-10T12:00:00Z')).toEqual({ before: 'en jul 2022', after: 'en dic 2026' });
    expect(readingDates('2026-12-17T18:47:00Z', '2026-12-22T18:26:00Z')).toEqual({ before: 'el 17 dic 2026', after: 'el 22 dic 2026' });
    expect(readingDates(null, '2026-12-10T12:00:00Z')).toEqual({ before: null, after: 'en dic 2026' });
  });
});
