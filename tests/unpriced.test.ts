import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlaceDish, PlaceDishHit, PlaceProductHit, ProductHit } from '@/lib/catalog';
import { pricedPlaces, sourceName, unpricedRows, withoutPrice, type PricedPlaces } from '@/lib/unpriced';

const searchProducts = vi.fn();
const searchPlaceProducts = vi.fn();
const searchPlaceDishes = vi.fn();
vi.mock('@/lib/catalog', async (original) => ({ ...(await original<object>()), searchProducts, searchPlaceProducts, searchPlaceDishes }));
vi.mock('@/lib/own-menus', () => ({ ownMenus: async () => new Map() }));

const { kindLines, NATIONWIDE, searchOwnMenus, searchSpellings, unpricedPlaces } = await import('@/lib/data');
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

describe('a search at some branches only', () => {
  const at = (vendor: string, id: string, price: number) => ({ product: { id, name: 'Pizza', price, section: null }, vendor: { id: vendor } }) as unknown as ProductHit;
  const page = (items: ProductHit[]) => ({ items, total: items.length, page: 1, limit: 100 });
  const lines: Record<string, ProductHit[]> = { '1,2': [at('1', 'a', 300), at('2', 'b', 100)], '3': [at('3', 'c', 200)] };
  const search = (branches: string[], page = 1) => searchSpellings({ sort: 'price_asc', perVendor: 2, limit: 2, page }, [], { branches, keep: () => true });

  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    searchProducts.mockReset().mockImplementation(async ({ vendorId }: { vendorId: string }) => page(lines[vendorId]));
  });

  it('reads each list of branches and shows them as one, counted whole', async () => {
    const first = await search(['1,2', '3']);
    expect(first).toMatchObject({ ok: true, value: { total: 3, stats: { vendors: 3, min: 100 } } });
    expect(first.ok && first.value.items.map(({ product }) => product.id)).toEqual(['b', 'c']);
    const second = await search(['1,2', '3'], 2);
    expect(second.ok && second.value.items.map(({ product }) => product.id)).toEqual(['a']);
  });

  it('with no branch asks for nothing: it would search everywhere', async () => {
    expect(await search([])).toMatchObject({ ok: true, value: { total: 0, items: [] } });
    expect(searchProducts).not.toHaveBeenCalled();
  });

  it('shows what it read when a list fails, without saying that it is all', async () => {
    searchProducts.mockImplementation(async ({ vendorId }: { vendorId: string }) => {
      if (vendorId === '3') throw new Error('timeout');
      return page(lines[vendorId]);
    });
    const some = await search(['1,2', '3']);
    expect(some).toMatchObject({ ok: true, value: { total: 2 } });
    expect(some.ok && some.value.stats).toBeUndefined();
    expect(await search(['3'])).toMatchObject({ ok: false });
  });

  it('reads deeper a branch whose first lines do not count, up to its whole menu', async () => {
    const water = (id: number) => at('1', `agua ${id}`, 900);
    const waters = Array.from({ length: 20 }, (_, index) => water(index));
    searchProducts.mockImplementation(async ({ perVendor }: { perVendor?: number }) =>
      page(perVendor === 1 ? [waters[0], lines['1,2'][1]] : perVendor === 20 ? waters : [...waters, lines['1,2'][0]]),
    );
    const found = await searchSpellings({ sort: 'price_desc', perVendor: 2, limit: 9 }, [], {
      branches: ['1,2'],
      readPerVendor: 1,
      keep: ({ product }) => !product.id.startsWith('agua'),
    });
    expect(found.ok && found.value.items.map(({ product }) => product.id)).toEqual(['a', 'b']);
    expect(found.ok && found.value.stats).toBeDefined();
    expect(searchProducts.mock.calls.map(([query]) => [query.vendorId, query.perVendor])).toEqual([
      ['1,2', 1],
      ['1', 20],
      ['1', undefined],
    ]);
  });

  it('a type of food asks for each dish at each list', async () => {
    const dish = getDish('pizza')!;
    searchProducts.mockResolvedValue(page([]));
    expect(await kindLines([dish], { sort: 'price_asc' }, 2, null, ['1,2', '3'])).toMatchObject({ ok: true, value: { items: [] } });
    expect(searchProducts.mock.calls.map(([query]) => query.vendorId)).toEqual(['1,2', '3']);
    searchProducts.mockClear();
    await kindLines([dish], { sort: 'price_asc' }, 2, null, []);
    expect(searchProducts).not.toHaveBeenCalled();
  });
});

describe('a search put in another order', () => {
  const at = (id: number) => ({ product: { id: `${id}`, name: 'Pizza', price: id, section: null }, vendor: { id: `v${id}` } }) as unknown as ProductHit;
  // 450 lines, cheapest first, in catalog pages of any size.
  const lines = Array.from({ length: 450 }, (_, index) => at(index + 1));
  const rank = (hits: readonly ProductHit[]) => [...hits].sort((a, b) => Number(b.product.id === '300') - Number(a.product.id === '300'));
  const pay = ({ product }: ProductHit) => (product.id === '300' ? 0.5 : product.price!);
  const search = (page: number) => searchSpellings({ q: 'pizza', sort: 'price_asc', perVendor: 2, limit: 20, page }, [], { cards: { rank, pay, band: null } });
  const names = (found: Awaited<ReturnType<typeof search>>) => (found.ok ? found.value.items.map(({ product }) => product.id) : []);

  beforeEach(() => {
    searchProducts.mockReset().mockImplementation(async ({ page = 1, limit }: { page?: number; limit: number }) => ({
      items: lines.slice((page - 1) * limit, page * limit),
      total: lines.length,
      page,
      limit,
      stats: { products: 450, vendors: 450, min: 1, median: 225 },
    }));
  });

  it('reads 300 lines and puts first one the catalog had at the end of them', async () => {
    const found = await search(1);
    expect(names(found).slice(0, 3)).toEqual(['300', '1', '2']);
    expect(found).toMatchObject({ value: { total: 450, least: 0.5, stats: { products: 450 } } });
    expect(searchProducts).toHaveBeenCalledTimes(3);
  });

  it('shows every line once from the first page to the last, those past the 300 in the order of the catalog', async () => {
    const all = [];
    for (let page = 1; page <= 23; page++) all.push(...names(await search(page)));
    expect(new Set(all).size).toBe(450);
    expect(all.length).toBe(450);
    expect(names(await search(16))[0]).toBe('301');
  });

  describe('up to a highest price, with cards that bring dearer lines under it', () => {
    const MAX = 450;
    // Every tenth line over the limit, up to 520, costs half with the card: 7 of them.
    const shop = Array.from({ length: 600 }, (_, index) => at(index + 1));
    const fits = ({ product }: ProductHit) => product.price! > MAX && product.price! % 10 === 0;
    const half = (hit: ProductHit) => (fits(hit) ? hit.product.price! / 2 : hit.product.price!);
    const band = { prices: { minPrice: MAX, maxPrice: 520 }, has: fits, hasAtPlace: () => false };
    const byPay = (hits: readonly ProductHit[]) => [...hits].sort((a, b) => half(a) - half(b));
    const look = (page: number, sort: 'price_asc' | 'price_desc' | 'newest' = 'price_asc', rules = {}) =>
      searchSpellings({ q: 'pizza', sort, maxPrice: MAX, perVendor: 2, limit: 20, page }, [], {
        cards: { rank: sort === 'price_desc' ? (hits) => byPay(hits).reverse() : sort === 'newest' ? (hits) => [...hits] : byPay, pay: half, band },
        ...rules,
      });

    beforeEach(() => {
      searchProducts.mockReset().mockImplementation(async (query: { page?: number; limit: number; minPrice?: number; maxPrice?: number; sort?: string }) => {
        const inPrice = shop.filter(({ product }) => product.price! >= (query.minPrice ?? 0) && product.price! <= (query.maxPrice ?? Infinity));
        const sorted = query.sort === 'price_desc' ? inPrice.reverse() : inPrice;
        const page = query.page ?? 1;
        return { items: sorted.slice((page - 1) * query.limit, page * query.limit), total: sorted.length, page, limit: query.limit, stats: { products: sorted.length } };
      });
    });

    it.each(['price_asc', 'price_desc', 'newest'] as const)('loses none of the lines under it nor repeats one, by %s', async (sort) => {
      const all: string[] = [];
      for (let page = 1; page <= 23; page++) all.push(...names(await look(page, sort)));
      expect(all).toHaveLength(457);
      expect(new Set(all).size).toBe(457);
      expect(['460', '470', '480', '490', '500', '510', '520'].every((id) => all.includes(id))).toBe(true);
      expect(await look(1, sort)).toMatchObject({ value: { total: 457 } });
    });

    it('puts them where what is paid says', async () => {
      const second = names(await look(12));
      // 460 costs 230 with the card, beside the one of 230.
      expect(Math.abs(second.indexOf('460') - second.indexOf('230'))).toBe(1);
    });

    it('with a filter checked here, adds only those that pass it', async () => {
      const keep = ({ product }: ProductHit) => product.price! % 20 === 0;
      const found = await look(1, 'price_asc', { keep });
      // 15 of the first 300 lines read, and 460, 480, 500 and 520.
      expect(found).toMatchObject({ value: { total: 19 } });
    });
  });

  it('without an order of its own asks once, as always', async () => {
    searchProducts.mockClear();
    await searchSpellings({ q: 'pizza', sort: 'price_asc', perVendor: 2, limit: 20, page: 1 }, []);
    expect(searchProducts).toHaveBeenCalledTimes(1);
  });
});
