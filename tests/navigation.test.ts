import { describe, expect, it } from 'vitest';
import { isPageChange } from '@/lib/navigation';

const here = 'https://antojo.cambio-uruguay.com/buscar?q=milanesa';

describe('isPageChange', () => {
  it('counts another page or other search parameters of this site', () => {
    expect(isPageChange(here, '/plato/milanesa-napolitana')).toBe(true);
    expect(isPageChange(here, '/buscar?q=milanesa&pagina=2')).toBe(true);
    expect(isPageChange(here, 'https://antojo.cambio-uruguay.com/')).toBe(true);
  });

  it('ignores the same page, a #anchor of it, other sites and non-web links', () => {
    expect(isPageChange(here, '/buscar?q=milanesa')).toBe(false);
    expect(isPageChange(here, '/buscar?q=milanesa#resultados')).toBe(false);
    expect(isPageChange(here, '#resultados')).toBe(false);
    expect(isPageChange(here, 'https://www.pedidosya.com.uy/restaurantes')).toBe(false);
    expect(isPageChange(here, 'tel:+59899000000')).toBe(false);
    expect(isPageChange(here, 'mailto:hola@example.com')).toBe(false);
    expect(isPageChange(here, 'https://wa.me/59899000000')).toBe(false);
  });

  it('never throws on a broken address', () => {
    expect(isPageChange('not a url', '/plato/x')).toBe(false);
    expect(isPageChange(here, 'http://[::1')).toBe(false);
  });
});
