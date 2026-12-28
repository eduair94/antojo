import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  addFavorite,
  contactId,
  dishId,
  EMPTY_FAVORITES,
  favoriteQuery,
  freshen,
  isFavorite,
  lineId,
  MAX_FAVORITES,
  parseFavoriteBook,
  parseFavorites,
  placeId,
  removeFavorite,
  resolveFavorites,
  rowFavorite,
  settleFavorites,
  toFavorite,
  type Favorite,
} from '@/lib/favorites';

const fav = (n: number, extra: Partial<Favorite> = {}): Favorite => ({
  id: placeId(`app:${n}`),
  kind: 'lugar',
  name: `Local ${n}`,
  href: `/local/${n}`,
  order: {},
  savedAt: n,
  ...extra,
});
const ids = (items: Favorite[]) => items.map((item) => item.savedAt);

describe('favorites', () => {
  it('are saved newest first, once each, and taken out', () => {
    let book = addFavorite(addFavorite(EMPTY_FAVORITES, fav(1)), fav(2));
    book = addFavorite(book, { ...fav(1), savedAt: 3 });
    expect(ids(book.items)).toEqual([3, 2]);
    expect(isFavorite(book, fav(1).id)).toBe(true);
    book = removeFavorite(book, fav(1).id);
    expect(isFavorite(book, fav(1).id)).toBe(false);
    expect(removeFavorite(book, 'lugar:app:99')).toBe(book);
  });

  it('hold as many as the account takes', () => {
    let book = EMPTY_FAVORITES;
    for (let n = 1; n <= MAX_FAVORITES + 1; n++) book = addFavorite(book, fav(n));
    expect(book.items).toHaveLength(MAX_FAVORITES);
    expect(readFileSync('firestore.rules', 'utf8')).toMatch(new RegExp(`match /antojo_favorites/\\{uid\\} \\{[^}]*isList\\(${MAX_FAVORITES}\\);`));
  });

  it('come back from storage as they went in, and broken or hostile rows do not', () => {
    const line: Favorite = {
      id: lineId('carta:123', 'a:b-c'),
      kind: 'linea',
      name: 'Muzza',
      detail: 'Trouville',
      href: '/restaurante/trouville-123#carta',
      image: 'https://img/a.jpg',
      price: 420,
      seenAt: '2026-12-20T12:00:00Z',
      order: { phone: '+59826192230' },
      savedAt: 9,
    };
    expect(toFavorite(JSON.parse(JSON.stringify(line)))).toEqual(line);
    expect(parseFavorites([line, line, null, { ...line, id: 'otra' }, { ...fav(1), href: '//evil.com' }, { ...fav(2), href: 'javascript:alert(1)' }])).toEqual([line]);
    expect(parseFavoriteBook({ items: [line], pending: ['x', 'x', 4] })).toEqual({ items: [line], pending: ['x'] });
    expect(parseFavoriteBook(null)).toBe(EMPTY_FAVORITES);
  });
});

describe('the account', () => {
  const synced = (...items: Favorite[]) => ({ items, pending: [] });

  it('gets what was saved before signing in, and keeps what it had', () => {
    const local = addFavorite(EMPTY_FAVORITES, fav(5));
    expect(ids(resolveFavorites(local, [fav(1)]))).toEqual([5, 1]);
  });

  it('wins for everything not changed here: one removed on another device does not come back', () => {
    expect(ids(resolveFavorites(synced(fav(1), fav(2)), [fav(2)]))).toEqual([2]);
    // Another account on the same browser never receives the first one's list.
    expect(resolveFavorites(synced(fav(1)), [])).toEqual([]);
  });

  it('keeps a heart taken off here that it still has', () => {
    expect(ids(resolveFavorites(removeFavorite(synced(fav(1), fav(2)), fav(1).id), [fav(1), fav(2)]))).toEqual([2]);
  });

  it('settles what was sent; a tap made meanwhile stays pending', () => {
    const sent = addFavorite(synced(fav(1)), fav(2));
    const merged = resolveFavorites(sent, [fav(1), fav(7)]);
    expect(settleFavorites(sent, sent, merged)).toEqual({ items: [fav(7), fav(2), fav(1)], pending: [] });

    const added = settleFavorites(sent, addFavorite(sent, fav(3)), merged);
    expect(ids(added.items)).toEqual([7, 3, 2, 1]);
    expect(added.pending).toEqual([fav(3).id]);

    const undone = settleFavorites(sent, removeFavorite(sent, fav(2).id), merged);
    expect(ids(undone.items)).toEqual([7, 1]);
    expect(undone.pending).toEqual([fav(2).id]);
  });
});

describe('a line of a list', () => {
  const row = { vendor: 'Trouville', product: 'Muzza', image: null, price: 500, ownPrice: 420, observedAt: '2026-12-20T12:00:00Z', order: { phone: '+59826192230' } };

  it('is saved with its lowest price and an id the server can look up', () => {
    const app = rowFavorite({ ...row, key: '12-345', source: 'app', vendorId: '12', href: '/local/12' });
    expect(app).toMatchObject({ id: 'linea:app:12:345', name: 'Muzza', detail: 'Trouville', price: 420, order: row.order });
    const own = rowFavorite({ ...row, key: 'carta-987-a-b', source: 'carta', vendorId: 'carta:987', href: '/restaurante/x-987#carta', ownPrice: null });
    expect(own.id).toBe('linea:carta:987:a-b');
    expect(favoriteQuery(own.id, own.name)).toEqual({ place: { source: 'carta', id: '987' }, line: { id: 'a-b', name: 'Muzza' } });
  });

  it('reports its place to analytics the way the place’s page does', () => {
    expect([contactId('linea:app:12:345'), contactId('lugar:carta:987'), contactId(dishId('/plato/ramen'))]).toEqual(['12', 'g987', undefined]);
  });
});

describe('what the server is asked', () => {
  it('is a place or a line of it, never anything else', () => {
    expect(favoriteQuery('lugar:app:12', 'x')).toEqual({ place: { source: 'app', id: '12' } });
    for (const id of ['plato:/plato/ramen', 'lugar:app:12:3', 'linea:app:12', 'lugar:app:../x', 'lugar:web:1', '', 4, null]) expect(favoriteQuery(id, 'x'), String(id)).toBeNull();
    expect(favoriteQuery('linea:app:12:3', undefined)).toBeNull();
  });

  it('replaces the saved price and contacts, and keeps the saved link to the app', () => {
    const saved = fav(1, { price: 100, order: { phone: '+59826192230', app: 'https://app/x' } });
    expect(freshen(saved, { price: 120, order: { whatsapp: '+59899123456' } })).toMatchObject({ price: 120, order: { whatsapp: '+59899123456', app: 'https://app/x' } });
    expect(freshen(saved, { order: {} }).price).toBe(100);
    expect(freshen(saved, undefined)).toBe(saved);
    // A place that closed for good keeps no button, not even the app's.
    expect(freshen(saved, { closed: true, order: {} })).toMatchObject({ closed: true, order: {} });
  });
});
