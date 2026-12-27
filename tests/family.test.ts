import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FAMILY, SITE } from '@/lib/site';

describe('Uruguay a la vista', () => {
  // The same list, in the same order, is in the repositories of Cambio Uruguay, Con la tuya and Trama.
  it('names the four sites in the agreed order, this one without a link', () => {
    expect([FAMILY.name, FAMILY.page]).toEqual(['Uruguay a la vista', 'https://cambio-uruguay.com/proyectos']);
    expect(FAMILY.sites.map(({ name, href }) => [name, href])).toEqual([
      ['Cambio Uruguay', 'https://cambio-uruguay.com/'],
      ['Con la tuya', 'https://conlatuya.checkleaked.cc/'],
      ['Trama', 'https://tramasalud.uy/'],
      [SITE.name, null],
    ]);
  });

  it('is over the header on a wide screen and in the footer on a phone, never both', () => {
    const layout = readFileSync('app/layout.tsx', 'utf8');
    expect(layout.indexOf('<SiteFamily place="top" />')).toBeGreaterThan(layout.indexOf('Saltar al contenido'));
    expect(layout.indexOf('<SiteFamily place="top" />')).toBeLessThan(layout.indexOf('<SiteHeader />'));
    expect(readFileSync('components/layout/site-footer.tsx', 'utf8')).toContain('<SiteFamily place="footer" />');
    const strip = readFileSync('components/layout/site-family.tsx', 'utf8');
    expect(strip).toMatch(/top \? 'hidden [^']*md:block' : '[^']*md:hidden'/);
  });
});
