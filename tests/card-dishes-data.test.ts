import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CardPlace } from '@/lib/card-places';
import type { OfferRow } from '@/lib/offer-table';

/** What the page does with its dishes while the catalog fails, and with many searches at once. */

vi.mock('server-only', () => ({}));
const searchProducts = vi.fn();
const searchPlaceProducts = vi.fn();
vi.mock('@/lib/catalog', () => ({ searchProducts, searchPlaceProducts }));
vi.mock('@/lib/own-menus', () => ({ ownMenus: async () => new Map() }));
vi.mock('@/lib/taxonomy', () => ({ isDishProduct: () => true }));
vi.mock('@/lib/taxonomy/line-labels', () => ({ placeRef: () => ({}) }));
vi.mock('@/lib/card-places-data', () => ({
  cardPlaces: async () => ['1', 'carta:a', 'carta:b'].map((id) => ({ id, menu: true }) as CardPlace),
}));

interface Line {
  id: string;
  name: string;
}
const asRow = (owner: string, { id, name }: Line) => ({ key: `${owner}-${id}`, vendorId: owner, productId: id, product: name, price: 100 }) as OfferRow;
vi.mock('@/lib/data', () => ({
  onlyPriced: (hits: unknown[]) => hits,
  kitchensOf: async () => () => 'unread',
  cartaIsDish: () => true,
  offerRows: (hits: { product: Line; vendor: { id: string } }[]) => hits.map(({ product, vendor }) => asRow(vendor.id, product)),
  cartaRows: (hits: { product: Line; place: { id: string } }[]) => hits.map(({ product, place }) => asRow(`carta:${place.id}`, product)),
}));

const HOUR = 3_600_000;
const ofApp = (name: string) => ({ items: [{ product: { id: 'p', name }, vendor: { id: '1' } }], total: 1 });
const ofPlace = (id: string) => ({ items: [{ product: { id: 'p', name: 'Milanesa' }, place: { id } }], total: 1 });

let data: typeof import('@/lib/card-dishes-data');
beforeEach(async () => {
  vi.useFakeTimers({ now: new Date('2027-01-02T15:00:00Z'), toFake: ['Date'] });
  vi.resetModules();
  searchProducts.mockReset();
  searchPlaceProducts.mockReset();
  data = await import('@/lib/card-dishes-data');
});
afterEach(() => vi.useRealTimers());

const later = (hours: number) => vi.setSystemTime(Date.now() + hours * HOUR);

describe('dishesOf', () => {
  it('serves the dishes of before while the catalog fails, for a day', async () => {
    searchProducts.mockResolvedValue(ofApp('Chivito'));
    const first = await data.dishesOf(['1']);
    expect(JSON.stringify(first)).toContain('Chivito');

    later(7);
    searchProducts.mockRejectedValue(new Error('down'));
    expect(await data.dishesOf(['1'])).toEqual(first);
    const asked = searchProducts.mock.calls.length;
    // Not asked again at once.
    expect(await data.dishesOf(['1'])).toEqual(first);
    expect(searchProducts.mock.calls.length).toBe(asked);

    later(1);
    searchProducts.mockResolvedValue(ofApp('Pizza'));
    expect(JSON.stringify(await data.dishesOf(['1']))).toContain('Pizza');

    later(25);
    searchProducts.mockRejectedValue(new Error('down'));
    await expect(data.dishesOf(['1'])).rejects.toThrow('down');
  });

  it('leaves out the one menu that failed, not the others', async () => {
    searchPlaceProducts.mockImplementation(async ({ placeIds: [id] }: { placeIds: string[] }) => {
      if (id === 'b') throw new Error('down');
      return ofPlace(id);
    });
    const { places, missed } = await data.dishesOf(['carta:a', 'carta:b']);
    expect(Object.keys(places)).toEqual(['carta:a']);
    expect(missed).toEqual(['carta:b']);
  });
});

describe('dishesNamed', () => {
  it('runs two searches at once and refuses past the ones that may wait', async () => {
    let answer = () => {};
    const gate = new Promise<void>((resolve) => (answer = resolve));
    searchPlaceProducts.mockResolvedValue({ items: [], total: 0 });
    searchProducts.mockImplementation(async () => {
      await gate;
      return ofApp('Chivito');
    });
    const words = ['uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho'];
    const running = words.map((word) => data.dishesNamed(word));
    await vi.waitFor(() => expect(searchProducts).toHaveBeenCalledTimes(2));
    await expect(data.dishesNamed('nueve')).rejects.toBeInstanceOf(data.SearchesBusy);
    // The same words wait for the same answer.
    const again = data.dishesNamed('uno');
    answer();
    expect(await again).toEqual(await running[0]);
    await Promise.all(running);
    expect(searchProducts).toHaveBeenCalledTimes(words.length);
  });
});
