import { describe, expect, it } from 'vitest';
import { DIGEST_ITEMS, digestItems, digestMail, digestPush, digestSubject, type DigestItem } from '@/lib/follow/digest';
import type { News } from '@/lib/follow/news';

const drop: News = { kind: 'baja', total: 1, lines: [{ name: 'Muzzarella', price: 390, before: 450 }] };
const rise: News = { kind: 'sube', total: 1, lines: [{ name: 'Fainá', price: 120, before: 100 }] };
const place = (name: string, news: News[]): DigestItem => ({ kind: 'lugar', name, href: '/local/1', news });
const UNSUBSCRIBE = 'https://antojate.uy/api/seguir/baja?firma=abc.def';

describe('the notice of the day', () => {
  it('puts what costs less first, and leaves out what has nothing new', () => {
    const items = digestItems([place('Sube', [rise]), place('Nada', []), place('Baja', [rise, drop])]);
    expect(items.map(({ name }) => name)).toEqual(['Baja', 'Sube']);
    expect(items[0].news.map(({ kind }) => kind)).toEqual(['baja', 'sube']);
  });

  it('says the news itself in the subject when there is one thing', () => {
    expect(digestSubject([place('La Pasiva', [drop])])).toBe('La Pasiva: bajó Muzzarella: de $450 a $390');
    expect(digestSubject([place('A', [drop]), place('B', [drop]), place('C', [drop])])).toBe('Novedades de A, B y 1 más');
  });

  it('writes the same in text and in HTML, with the way out', () => {
    const { text, html } = digestMail([place('Bar <b>&</b>', [drop])], UNSUBSCRIBE);
    expect(text).toContain('- Bajó Muzzarella: de $450 a $390.');
    expect(text).toContain(UNSUBSCRIBE);
    expect(html).toContain('Bajó Muzzarella: de $450 a $390.');
    expect(html).toContain('firma=abc.def');
    expect(html).not.toContain('<b>&</b>');
    expect(html).not.toMatch(/<(img|script|link)\b/);
  });

  it('spells out a dozen and counts the rest', () => {
    const many = Array.from({ length: DIGEST_ITEMS + 3 }, (_, index) => place(`Bar ${index}`, [drop]));
    const { text } = digestMail(many, UNSUBSCRIBE);
    expect(text).toContain(`Bar ${DIGEST_ITEMS - 1}\n`);
    expect(text).not.toContain(`Bar ${DIGEST_ITEMS}\n`);
    expect(text).toContain('Hay novedades de 3 cosas más que seguís.');
  });

  it('fits a push notice, and takes one tap to what changed', () => {
    const one = digestPush([place('La Pasiva', [drop])]);
    expect(one).toEqual({ title: 'La Pasiva', body: 'Bajó Muzzarella: de $450 a $390', url: 'https://antojate.uy/local/1?utm_source=avisos&utm_medium=push' });
    const many = digestPush(Array.from({ length: 9 }, (_, index) => place(`Un bar de nombre bastante largo ${index}`, [drop])));
    expect(many.title).toBe('9 novedades de lo que seguís');
    expect(many.body.length).toBeLessThanOrEqual(160);
    expect(new URL(many.url).pathname).toBe('/avisos');
  });
});
