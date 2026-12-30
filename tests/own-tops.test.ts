import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  addPick,
  cleanText,
  freeSlots,
  hasContact,
  MAX_ENTRIES,
  MAX_SHARED,
  movePick,
  parseOwnTopBook,
  parseSharedAddress,
  parseSharedTop,
  resolveOwnTops,
  sharedAddress,
  shareProblem,
  slotId,
  STORED_TOPS,
  toPick,
  topId,
  toPublic,
  type OwnTop,
} from '@/lib/own-tops';

const top = (over: Partial<OwnTop> = {}): OwnTop => ({
  id: 'abcdefghij',
  title: 'Mis pizzas',
  entries: [
    { name: 'Uno', href: '/local/1' },
    { name: 'Dos', href: '/local/2' },
  ],
  savedAt: 10,
  ...over,
});

describe('text of a top', () => {
  it('is one line, cut whole, without characters that draw nothing or turn the text around', () => {
    expect(cleanText('  hola\n\t mundo ', 80)).toBe('hola mundo');
    expect(cleanText('a\u202Egpj.exe\u200B\u0000b', 80)).toBe('a gpj.exe b');
    // An emoji is two units: never half of one.
    expect(cleanText('aa🍕', 3)).toBe('aa');
    expect(cleanText(5, 10)).toBe('');
  });

  it('holds no way to contact anybody', () => {
    for (const text of [
      'entrá a https://x.y',
      'www.algo',
      'mirá pizza-gratis.com',
      'ofertas.com.uy/promo',
      'escribime a ana@example.com',
      'wa.me/598',
      '099 123 456',
      '+598 99123456',
      '2901 2345',
    ])
      expect(hasContact(text), text).toBe(true);
    for (const text of ['La mejor, a $ 1.250', 'Desde 1998 en 18 de Julio 1234', 'Rico.Me gustó', 'Fui 3 veces. Uy, qué bien', '10/10', 'Abierto 24 horas'])
      expect(hasContact(text), text).toBe(false);
  });
});

describe('entries', () => {
  it('link only to pages of this site and show only pictures of known hosts', () => {
    // A dish of a ranking by diet opens filtered; what is kept is its page.
    expect(toPick({ name: 'Pizza', href: '/plato/pizza?dieta=sin-tacc' })).toEqual({ name: 'Pizza', href: '/plato/pizza' });
    expect(toPick({ name: 'X', href: '/local/12#carta', image: 'https://pedidosya.dhmedia.io/image/a.jpg' })).toEqual({
      name: 'X',
      href: '/local/12',
      image: 'https://pedidosya.dhmedia.io/image/a.jpg',
    });
    for (const href of ['https://evil.example/', '//evil.example', '/\\evil.example', 'javascript:alert(1)', '/ingresar?volver=/', '/local/1/../../x', '/api/feedback'])
      expect(toPick({ name: 'X', href }), href).toEqual({ name: 'X' });
    for (const image of [
      'https://evil.example/a.png',
      'http://pedidosya.dhmedia.io/a.jpg',
      'https://pedidosya.dhmedia.io.evil.example/a',
      'https://a@pedidosya.dhmedia.io/a',
      '/api/x',
      'data:image/png;base64,AA',
    ])
      expect(toPick({ name: 'X', image }), image).toEqual({ name: 'X' });
    expect(toPick({ name: 'X', image: '/platos/ramen.webp' })?.image).toBe('/platos/ramen.webp');
    expect(toPick({ name: ' ' })).toBeNull();
  });

  it('are added once and up to the limit', () => {
    const { entries } = top();
    expect(addPick(entries, { name: 'Otro nombre', href: '/local/1' })).toBe(entries);
    expect(addPick(entries, { name: 'Tres' })).toHaveLength(3);
    const full = Array.from({ length: MAX_ENTRIES }, (_, index) => ({ name: `N ${index}` }));
    expect(addPick(full, { name: 'Más' })).toBe(full);
  });

  it('move to any position, the rest keeping their order', () => {
    const names = (list: { name: string }[]) => list.map(({ name }) => name).join('');
    const list = ['a', 'b', 'c', 'd'].map((name) => ({ name }));
    expect(names(movePick(list, 3, 0))).toBe('dabc');
    expect(names(movePick(list, 0, 2))).toBe('bcad');
    expect(names(movePick(list, 1, 99))).toBe('acdb');
    expect(movePick(list, 0, -1)).toBe(list);
  });
});

describe('the stored list', () => {
  it('drops what is broken', () => {
    const book = parseOwnTopBook({ items: [top(), { id: '../x', title: 'no' }, null, { ...top({ id: 'zzzzzzzzzz' }), entries: 'no' }], pending: ['abcdefghij', 3] });
    expect(book.items.map(({ id, entries }) => [id, entries.length])).toEqual([
      ['abcdefghij', 2],
      ['zzzzzzzzzz', 0],
    ]);
    expect(book.pending).toEqual(['abcdefghij']);
  });

  it('takes from the account, and only from it, whether a top is shared', () => {
    const shared = { slot: 0, author: 'Ana', version: 10 };
    // Edited here while another device shared it: both stay.
    const edited = top({ title: 'Cambiado', savedAt: 20 });
    expect(resolveOwnTops({ items: [edited], pending: [edited.id] }, [top({ shared })], STORED_TOPS)).toEqual([{ ...edited, shared }]);
    // Edited here while another device stopped sharing it: it does not come back.
    expect(resolveOwnTops({ items: [{ ...edited, shared }], pending: [edited.id] }, [top()], STORED_TOPS)).toEqual([edited]);
  });

  it('gives ids that read back and cannot be guessed from a counter', () => {
    const id = topId(crypto.getRandomValues(new Uint8Array(10)));
    expect(parseOwnTopBook({ items: [top({ id })] }).items).toHaveLength(1);
    expect(() => topId(new Uint8Array(3))).toThrow(RangeError);
  });
});

describe('sharing', () => {
  it('uses the free documents of the account, ten at most', () => {
    expect(freeSlots([])).toHaveLength(MAX_SHARED);
    expect(freeSlots([top({ shared: { slot: 0, author: '', version: 1 } })])[0]).toBe(1);
    expect(freeSlots(Array.from({ length: MAX_SHARED }, (_, slot) => top({ shared: { slot, author: '', version: 1 } })))).toEqual([]);
  });

  it('names a document the way firestore.rules works it out', async () => {
    expect(await slotId('uid-1', 3)).toBe(createHash('sha256').update('uid-1:3').digest('hex').slice(0, 20));
  });

  it('asks for a title, two entries and no links', () => {
    expect(shareProblem(top(), 'Ana')).toBeNull();
    expect(shareProblem(top({ title: '  ' }), 'Ana')).toContain('título');
    expect(shareProblem(top({ entries: [{ name: 'Uno' }] }), 'Ana')).toContain('2');
    expect(shareProblem(top(), 'ana@example.com')).toContain('correos');
    expect(shareProblem(top({ entries: [{ name: 'Uno', note: 'www.x.com' }, { name: 'Dos' }] }), '')).toContain('enlaces');
  });

  it('publishes nothing of the account but the chosen name', () => {
    expect(Object.keys(toPublic(top({ shared: { slot: 1, author: 'x', version: 1 } }), 1, ' Ana ')).sort()).toEqual(['author', 'entries', 'intro', 'key', 'slot', 'title']);
  });
});

describe('a public top', () => {
  const document = 'a'.repeat(20);
  const address = sharedAddress(document, 'abcdefghij');
  const copy = { ...toPublic(top({ intro: 'Porque sí' }), 0, 'Ana'), updatedAt: '2026-12-28T10:00:00.123456Z' };

  it('reads back at its own address only', () => {
    expect(parseSharedAddress(address)).toEqual({ document, id: 'abcdefghij' });
    for (const wrong of ['x', `${address}/..`, address.toUpperCase(), `${document}-abc`]) expect(parseSharedAddress(wrong), wrong).toBeNull();
    expect(parseSharedTop(address, copy)).toMatchObject({ title: 'Mis pizzas', author: 'Ana', intro: 'Porque sí', updatedAt: Date.parse('2026-12-28T10:00:00.123Z') });
    // The slot was used again for another top: the old link must not show it.
    expect(parseSharedTop(address, { ...copy, key: 'zzzzzzzzzz' })).toBeNull();
    expect(parseSharedTop(address, { ...copy, hidden: true })).toBeNull();
  });

  it('is cleaned whatever was written straight to the database', () => {
    const shown = parseSharedTop(address, {
      ...copy,
      title: 'Entrá a casino.com ya',
      author: 'yo@spam.com',
      intro: { evil: 1 },
      entries: [{ name: 'Uno', href: 'https://evil.example', note: 'llamá al 099 123 456', image: 'https://evil.example/x.png' }, 'no', { name: 7 }],
    });
    expect(shown).toMatchObject({ title: 'Entrá a … ya', author: '…', intro: null, entries: [{ name: 'Uno', note: 'llamá al …' }] });
    expect(JSON.stringify(shown)).not.toContain('evil');
    expect(parseSharedTop(address, { key: 'abcdefghij' })).toBeNull();
  });
});
