import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlaceDish, PlaceDishHit, PlaceProductHit, ProductHit } from '@/lib/catalog';
import { pricedPlaces, sourceName, unpricedRows, withoutPrice, type PricedPlaces } from '@/lib/unpriced';

const searchProducts = vi.fn();
const searchPlaceProducts = vi.fn();
const searchPlaceDishes = vi.fn();
vi.mock('@/lib/catalog', async (original) => ({ ...(await original<object>()), searchProducts, searchPlaceProducts, searchPlaceDishes }));
vi.mock('@/lib/own-menus', () => ({ ownMenus: async () => new Map() }));

const { NATIONWIDE, searchOwnMenus, unpricedPlaces } = await import('@/lib/data');
const { allDishPages, getDish } = await import('@/lib/dish');

const hit = (id: string, name: string, vendorIds: string[] = [], menuItems = 0) =>
  ({ dish: { id: `${id}-${name}`, name }, place: { id, vendorIds, menuItems }, branches: 1 }) as unknown as PlaceDishHit;
const whole = (ids: string[] = []): PricedPlaces => ({ ids: new Set(ids), appComplete: true, ownMenusComplete: true });
const ids = (rows: { place: { id: string } }[]) => rows.map((row) => row.place.id);

describe('dishes without a price', () => {
  it('lists each place once, those already listed with a price left out', () => {
    const hits = [
      hit('1', 'Boerek'),
      hit('2', 'Boerek', ['v2', 'v9']),
      hit('3', 'Boerek de queso', ['v3']),
      hit('3', 'Boerek de carne', ['v3']),
      hit('4', 'Boerek'),
      { ...hit('5', 'x'), place: null },
    ];
    const priced = [...pricedPlaces([{ vendorId: 'carta:1' }, { vendorId: 'v2' }])];
    expect(unpricedRows(hits, whole(priced)).map((row) => [row.place.id, row.dish.name])).toEqual([
      ['3', 'Boerek de queso'],
      ['4', 'Boerek'],
    ]);
  });

  it('says nothing of a place whose price may be in a list that was cut', () => {
    const hits = [hit('app', 'Boerek', ['v3']), hit('menu', 'Boerek', [], 40), hit('neither', 'Boerek')];
    expect(ids(unpricedRows(hits, whole()))).toEqual(['app', 'menu', 'neither']);
    expect(ids(unpricedRows(hits, { ...whole(), appComplete: false }))).toEqual(['menu', 'neither']);
    expect(ids(unpricedRows(hits, { ...whole(), ownMenusComplete: false }))).toEqual(['app', 'neither']);
  });

  it("drops from a place's list what one of its menus prices, by name or as the same dish", () => {
    const named = ['Ramen', 'Chivito al plato', 'Boerek'].map((name) => ({ id: name, name }) as PlaceDish);
    const dishOf = ({ name }: { name: string }) => (name.startsWith('Chivito') ? { slug: 'chivito' } : undefined);
    expect(withoutPrice(named, [{ name: 'RAMÉN' }, { name: 'Chivito canadiense' }, { name: 'Agua' }], dishOf).map(({ name }) => name)).toEqual(['Boerek']);
  });

  it('names the source', () => {
    expect(sourceName({ readFrom: 'text', sourceUrl: 'https://www.instagram.com/p/x/' })).toBe('su Instagram');
    expect(sourceName({ readFrom: 'text', sourceUrl: 'https://a.uy/menu' })).toBe('su web');
    expect(sourceName({ readFrom: 'picture', sourceUrl: 'https://www.instagram.com/p/x/' })).toBe('una foto de su carta');
  });
});

describe("a dish's places without a price", () => {
  // Another object for each test: the reads of a dish are cached by it.
  const base = getDish(allDishPages().find((dish) => !dish.curated && dish.appVendors >= 3 && dish.vendors <= 20 && dish.queries.length === 1)!.slug)!;
  const name = [...base.keys!][0];
  const line = {
    product: { id: 'p', name, price: 300, section: null, description: null, image: null },
    vendor: { id: 'v1', name: 'v1', lat: null, lng: null, deliveryMethods: [] },
  } as unknown as ProductHit;
  const page = (items: unknown[], total = items.length) => ({ items, total, page: 1, limit: 100 });

  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    searchProducts.mockReset().mockResolvedValue(page([line]));
    searchPlaceProducts.mockReset().mockResolvedValue(page([]));
    searchPlaceDishes.mockReset().mockResolvedValue(page([hit('sold', name, ['v1']), hit('app', name, ['v2']), hit('menu', name, [], 12), hit('neither', name)]));
  });

  it('are those neither the app nor an own menu prices', async () => {
    expect(ids(await unpricedPlaces({ ...base }, NATIONWIDE))).toEqual(['app', 'menu', 'neither']);
  });

  it("leave out the app's when its read was cut, for a dish written by hand too", async () => {
    searchProducts.mockResolvedValue(page(Array(100).fill(line), 5000));
    expect(ids(await unpricedPlaces({ ...base, curated: true, rule: null }, NATIONWIDE))).toEqual(['menu', 'neither']);
  });

  it('leave out the places with a menu when the own menus could not be read', async () => {
    searchPlaceProducts.mockRejectedValue(new Error('timeout'));
    expect(ids(await unpricedPlaces({ ...base }, NATIONWIDE))).toEqual(['app', 'neither']);
  });

  it("leave out the app's around a point, where its price may be just outside", async () => {
    expect(ids(await unpricedPlaces({ ...base }, { lat: -34.9, lng: -56.1, radiusKm: 2 }))).toEqual(['menu', 'neither']);
  });

  it("leave out the app's in a city the app and Google may not agree on", async () => {
    expect(ids(await unpricedPlaces({ ...base }, { city: 'maldonado' }))).not.toContain('app');
    expect(ids(await unpricedPlaces({ ...base }, { city: 'montevideo' }))).toContain('app');
  });

  it('do not hold the page', async () => {
    vi.useFakeTimers();
    try {
      searchPlaceDishes.mockReturnValue(new Promise(() => {}));
      const rows = unpricedPlaces({ ...base }, NATIONWIDE);
      await vi.advanceTimersByTimeAsync(2500);
      expect(await rows).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a search of own menus says when it is not all there is', async () => {
    const own = (id: string) => ({ product: { id, name, price: 300 }, place: { id } }) as unknown as PlaceProductHit;
    const search = () => searchOwnMenus({ q: 'x', sort: 'price_asc', limit: 2 }, ['y']);
    searchPlaceProducts.mockResolvedValue(page([own('1')]));
    expect(await search()).toMatchObject({ complete: true });
    searchPlaceProducts.mockResolvedValue(page([own('1')], 9));
    expect(await search()).toMatchObject({ complete: false });
    searchPlaceProducts.mockResolvedValueOnce(page([own('1')])).mockRejectedValueOnce(new Error('timeout'));
    expect(await search()).toMatchObject({ complete: false, items: [{ product: { id: '1' } }] });
  });
});
