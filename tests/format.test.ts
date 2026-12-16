import { describe, expect, it } from 'vitest';
import { perUnit, thumbnail } from '@/lib/format';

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

  it('leaves other hosts alone', () => {
    expect(thumbnail('https://example.com/a.jpg', 160)).toBe('https://example.com/a.jpg');
  });
});
