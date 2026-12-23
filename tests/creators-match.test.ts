import { describe, expect, it } from 'vitest';
import { Matcher, atPlace } from '../scripts/creators/match';
import type { CatalogPlace } from '../scripts/tops/common';

const place = (id: string, name: string, more: Partial<CatalogPlace> = {}): CatalogPlace => ({
  id,
  name,
  kind: 'burger',
  street: null,
  city: 'Montevideo',
  rating: 4.5,
  ratingCount: 100,
  vendorIds: [],
  closed: null,
  instagram: null,
  logo: null,
  lat: 0,
  lng: 0,
  menuItems: 0,
  menuSearch: null,
  ...more,
});

const catalog = {
  places: [
    place('1', 'The Burger Vilas', { street: 'Av Sarmiento 2595', instagram: 'theburgervilas', vendorIds: ['90'] }),
    place('2', 'The Burger Vilas', { street: 'Orinoco 4984', instagram: 'theburgervilas' }),
    place('3', 'The Burger Vilas', { street: 'Gorlero 800', city: 'Punta del Este' }),
    place('4', 'Billy Burgers'),
  ],
  vendors: [
    { id: '91', name: 'Billy Burgers Centro', city: 'montevideo', rating: null, ratingCount: null, menuProducts: 5, logo: null, lat: null, lng: null, deliveryMethods: [] },
  ],
} as unknown as ConstructorParameters<typeof Matcher>[0];

const ids = (options: { placeId: string | null }[]) => options.map(({ placeId }) => placeId);

describe('which place a video talks about', () => {
  const matcher = new Matcher(catalog);

  it('knows a place by the Instagram the video names', () => {
    expect(ids(matcher.account('@TheBurgerVilas'))).toEqual(['1', '2']);
    expect(matcher.account('otra')).toEqual([]);
    expect(matcher.account(null)).toEqual([]);
  });

  it('offers every branch with that name, and the ones only on the delivery app', () => {
    expect(ids(matcher.options('burger vilas')).slice(0, 3).sort()).toEqual(['1', '2', '3']);
    expect(matcher.options('Billy Burgers').some(({ vendorIds }) => vendorIds.includes('91'))).toBe(true);
  });

  it('tells the branches apart by street and number, then by city', () => {
    const options = matcher.options('The Burger Vilas');
    expect(ids(atPlace(options, 'Orinoco 4984, Malvín'))).toEqual(['2']);
    expect(ids(atPlace(options, 'en Punta del Este'))).toEqual(['3']);
    // The street without its number may be any corner of it.
    expect(atPlace(options, 'Sarmiento')).toHaveLength(options.length);
    expect(atPlace(options, null)).toHaveLength(options.length);
  });
});
