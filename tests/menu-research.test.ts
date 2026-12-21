import { describe, expect, it } from 'vitest';
import type { PlaceProduct } from '@/lib/catalog';
import { menuFromPictures, menuSourceText, researchLines, sourceLabel } from '@/lib/menu-research';

const item = (verified: boolean) => ({ verified }) as PlaceProduct;

describe('menu research lines', () => {
  it('names each source the way a visitor knows it', () => {
    expect(sourceLabel({ kind: 'website', url: 'https://www.nostremamme.com.uy/' })).toBe('Su sitio web (nostremamme.com.uy)');
    expect(sourceLabel({ kind: 'instagram', url: 'https://www.instagram.com/laruedda/' })).toBe('Instagram @laruedda');
    expect(sourceLabel({ kind: 'link_page', url: 'https://linktr.ee/lagruta' })).toBe('Su página de enlaces (linktr.ee)');
    expect(sourceLabel({ kind: 'facebook', url: 'https://facebook.com/x' })).toBe('Facebook');
  });

  it('puts the source with the menu first and says what each gave', () => {
    const lines = researchLines({
      status: 'found',
      checkedAt: '2026-12-21T18:00:00.000Z',
      sources: [
        { kind: 'website', url: 'https://nostremamme.com.uy', outcome: 'unreadable', items: 0 },
        { kind: 'instagram', url: 'https://www.instagram.com/nostre_mamme/', outcome: 'menu', items: 14, proof: 'locality' },
        { kind: 'facebook', url: 'https://facebook.com/nostre', outcome: 'not_read', items: 0 },
      ],
    });
    expect(lines.map((line) => [line.label, line.outcome, line.found])).toEqual([
      ['Instagram @nostre_mamme', 'tiene la carta con precios (14)', true],
      ['Su sitio web (nostremamme.com.uy)', 'no se pudo abrir', false],
      ['Facebook', 'todavía no lo revisamos', false],
    ]);
    expect(researchLines(null)).toEqual([]);
  });
});

describe('menu source', () => {
  it('flags menus read from pictures', () => {
    expect(menuFromPictures({ url: 'https://www.instagram.com/nostre_mamme/', items: [item(false)] })).toBe(true);
    expect(menuFromPictures({ url: 'https://lagruta.uy/carta.pdf', items: [item(false), item(false)] })).toBe(true);
    expect(menuFromPictures({ url: 'https://lagruta.uy/carta', items: [item(true), item(false)] })).toBe(false);
  });

  it('says where the menu came from', () => {
    expect(menuSourceText({ url: 'https://www.instagram.com/nostre_mamme/', items: [item(false)] })).toBe('De las fotos de su Instagram (@nostre_mamme)');
    expect(menuSourceText({ url: 'https://lagruta.uy/carta.pdf', items: [item(false)] })).toBe('De la carta escaneada del propio local');
    expect(menuSourceText({ url: 'https://lagruta.uy/carta', items: [item(true)] })).toBe('Del sitio del propio local');
  });
});
