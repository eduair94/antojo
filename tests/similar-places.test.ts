import { describe, expect, it } from 'vitest';
import type { Place } from '@/lib/catalog';
import { alikeTitle, closestAlike } from '@/lib/similar-places';

const here = { id: '1', kind: 'bakery', lat: -34.72, lng: -55.88 } as const;
const place = (id: string, over: Partial<Place> = {}) =>
  ({ id, name: id, kind: 'bakery', lat: here.lat, lng: here.lng, vendorIds: [], menuItems: 12, closed: null, distanceMeters: null, ...over }) as Place;
const ids = (places: Place[], most = 4) => closestAlike(here, places, most).map(({ id }) => id);

describe('the places offered by one whose menu we do not have', () => {
  it('are the closest of its kind with prices, on an app or of their own', () => {
    expect(ids([place('far', { lat: -34.76 }), place('app', { lat: -34.73, menuItems: 0, vendorIds: ['9'] }), place('next', { lat: -34.721 })])).toEqual(['next', 'app', 'far']);
  });

  it('leaves out itself, the closed ones, other kinds and those without a price', () => {
    expect(
      ids([place('1'), place('shut', { closed: 'temporary' }), place('bar', { kind: 'bar' }), place('none', { menuItems: 0 }), place('unread', { menuItems: undefined })]),
    ).toEqual([]);
  });

  it('stops at 10 km and at the number asked for', () => {
    expect(ids([place('a'), place('b'), place('c'), place('other town', { lat: -34.9 })], 2)).toEqual(['a', 'b']);
    expect(ids([place('other town', { lat: -34.9 })])).toEqual([]);
  });

  it('carry their own distance, whatever the row said', () => {
    const [near] = closestAlike(here, [place('near', { lat: -34.73, distanceMeters: 5 })], 1);
    expect(near.distanceMeters).toBeGreaterThan(1_100);
    expect(near.distanceMeters).toBeLessThan(1_125);
  });

  it('have a heading that reads well for every kind', () => {
    expect(alikeTitle('bakery')).toBe('Panaderías y confiterías cerca, con precios');
    expect(alikeTitle('sushi')).toBe('Sushi cerca, con precios');
  });
});
