import { beforeEach, expect, it, vi } from 'vitest';
import DrinkPage, { generateMetadata as drinkMetadata } from '@/app/bebida/[slug]/page';
import DishPage, { generateMetadata as dishMetadata } from '@/app/plato/[slug]/page';
import DishInZonePage, { generateMetadata as zoneMetadata } from '@/app/plato/[slug]/[zona]/page';
import { priceStats, searchPlaceProducts, searchProducts, type ProductSearch } from '@/lib/catalog';
import { dishByCity } from '@/lib/data';
import { allDishPages } from '@/lib/dish';

// Outside a server render React.cache is a pass-through. Simulate one request
// per test, comparing arguments by identity as the server renderer does.
const request = vi.hoisted(() => new Map<unknown, { args: unknown[]; value: unknown }[]>());
vi.mock('react', async (original) => ({
  ...(await original<object>()),
  cache:
    (read: (...args: unknown[]) => unknown) =>
    (...args: unknown[]) => {
      const entries = request.get(read) ?? [];
      const found = entries.find((entry) => entry.args.length === args.length && args.every((arg, i) => Object.is(entry.args[i], arg)));
      if (found) return found.value;
      const value = read(...args);
      request.set(read, [...entries, { args, value }]);
      return value;
    },
}));

vi.mock('@/lib/catalog', async (original) => {
  const empty = async () => ({ items: [], page: 1, limit: 100, total: 0 });
  return {
    ...(await original<object>()),
    zones: async () => ({ items: ['salto', 'maldonado'].map((city) => ({ id: city, city, name: city, kind: 'city' })) }),
    searchProducts: vi.fn(empty),
    searchPlaceProducts: vi.fn(empty),
    searchPlaceDishes: empty,
    priceStats: vi.fn(async () => ({ overall: { vendors: 0 }, groups: [] })),
  };
});
vi.mock('@/lib/own-menus', () => ({ ownMenus: async () => new Map() }));

// The kitchen directory has a separate, process-wide catalog read.
vi.mock('@/lib/diet-lines', () => ({ kitchensRead: async () => () => 'clean' }));

beforeEach(() => {
  request.clear();
  vi.resetAllMocks();
});

function iceCream(city: string, price: number): ProductSearch {
  const product = { id: 'ice', name: 'Helado de chocolate', price, section: null, description: null, image: null };
  const vendor = { id: city, name: 'Heladería', city, deliveryMethods: [], services: [] };
  return { items: [{ product, vendor }], page: 1, limit: 100, total: 1 } as unknown as ProductSearch;
}

it('can still show the menu when the catalog recovers after a failed metadata read', async () => {
  const params = { slug: 'helado', zona: 'salto' };
  vi.mocked(searchProducts).mockResolvedValue(iceCream('salto', 320));
  vi.mocked(priceStats).mockRejectedValueOnce(new Error('catalog temporarily unavailable'));
  await zoneMetadata({ params: Promise.resolve(params) });
  const page = await DishInZonePage({ params: Promise.resolve({ ...params }) });
  expect(page.props.rows).toMatchObject([{ city: 'salto', price: 320 }]);
  expect(priceStats).toHaveBeenCalledTimes(2);
  expectSingleReads();
});

it('keeps the first page but lets the menu recover a second page that metadata could not read', async () => {
  const params = { slug: 'helado', zona: 'salto' };
  let second = 0;
  vi.mocked(searchProducts).mockImplementation(async ({ page = 1, perVendor }) => {
    if (perVendor === 1) return iceCream('salto', 320);
    if (page === 2 && ++second === 1) throw new Error('interrupted response');
    const hit = iceCream('salto', 320).items[0];
    const items = Array.from({ length: page === 1 ? 100 : 1 }, (_, i) => ({ ...hit, vendor: { ...hit.vendor, id: `${page}-${i}` } }));
    return { items, page, limit: 100, total: 101 };
  });
  await zoneMetadata({ params: Promise.resolve(params) });
  const page = await DishInZonePage({ params: Promise.resolve({ ...params }) });
  expect(page.props.rows).toHaveLength(101);
  expect(
    vi
      .mocked(searchProducts)
      .mock.calls.filter(([query]) => query.perVendor === 5)
      .map(([query]) => query.page),
  ).toEqual([1, 2, 2]);
});

it('lets a concurrent city list recover the failed nationwide read', async () => {
  const slug = 'hamburguesa';
  const meal = iceCream('salto', 320);
  meal.items[0].product.name = 'Hamburguesa con queso';
  vi.mocked(searchProducts)
    .mockRejectedValueOnce(new Error('connection dropped'))
    .mockImplementation(async ({ city }) => (city ? { items: [], page: 1, limit: 100, total: 0 } : meal));
  const [, page] = await Promise.all([dishMetadata({ params: Promise.resolve({ slug }) }), DishPage({ params: Promise.resolve({ slug }) })]);
  expect(await dishByCity(page.props.dish)).toMatchObject({ ok: true, value: { groups: [{ city: 'salto', min: 320 }] } });
  expect(page.props.rows).toEqual([]);
  expect((await dishMetadata({ params: Promise.resolve({ slug }) })).description).toContain('$320');
  expect(vi.mocked(searchProducts).mock.calls.filter(([query]) => !query.city)).toHaveLength(2);
  expect(vi.mocked(searchProducts).mock.calls.filter(([query]) => query.city)).toHaveLength(2);
  expect(searchPlaceProducts).toHaveBeenCalledTimes(1);
});

it('gives the recovered price to the menu even when it asked before the metadata', async () => {
  const params = { slug: 'helado', zona: 'salto' };
  vi.mocked(searchProducts).mockResolvedValue(iceCream('salto', 320));
  vi.mocked(priceStats).mockRejectedValueOnce(new Error('connection dropped'));
  const [page, metadata] = await Promise.all([DishInZonePage({ params: Promise.resolve(params) }), zoneMetadata({ params: Promise.resolve({ ...params }) })]);
  expect(page.props.rows).toMatchObject([{ city: 'salto', price: 320 }]);
  expect(metadata.description).toContain('$320');
  expect(priceStats).toHaveBeenCalledTimes(2);
  expectSingleReads();
});

it('uses the first successful answer for all readers when a slow request finishes last', async () => {
  vi.useFakeTimers();
  try {
    const params = { slug: 'helado', zona: 'salto' };
    vi.mocked(searchProducts).mockResolvedValue(iceCream('salto', 320));
    vi.mocked(priceStats).mockImplementationOnce(async () => {
      await new Promise((resolve) => setTimeout(resolve, 6800));
      throw new Error('Catalog API 500');
    });
    const page = () => DishInZonePage({ params: Promise.resolve({ ...params }) });
    const start = Date.now();
    const reading = Promise.allSettled([page(), zoneMetadata({ params: Promise.resolve(params) }), page()]).then((results) => ({ results, elapsed: Date.now() - start }));
    await vi.runAllTimersAsync();
    const { results, elapsed } = await reading;
    const menu = { status: 'fulfilled', value: { props: { rows: [{ city: 'salto', price: 320 }] } } };
    expect(results).toMatchObject([menu, { status: 'fulfilled', value: { description: expect.stringContaining('$320') } }, menu]);
    expect(elapsed).toBeLessThan(200);
    expect((await page()).props.rows).toMatchObject(menu.value.props.rows);
    expect(priceStats).toHaveBeenCalledTimes(2);
    expectSingleReads();
  } finally {
    vi.useRealTimers();
  }
});

it('does not turn two concurrent slow catalog failures into two successive waits', async () => {
  vi.useFakeTimers();
  try {
    const params = { slug: 'helado', zona: 'salto' };
    // During the December outage the catalog took 6.8 seconds to return a 500.
    vi.mocked(priceStats).mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 6800));
      throw new Error('Catalog API 500');
    });
    const started = Date.now();
    const result = Promise.allSettled([zoneMetadata({ params: Promise.resolve(params) }), DishInZonePage({ params: Promise.resolve({ ...params }) })]);
    await vi.runAllTimersAsync();
    const [metadata, page] = await result;
    expect(metadata.status).toBe('fulfilled');
    expect(page).toMatchObject({ status: 'rejected', reason: { name: 'CatalogUnavailable' } });
    expect(Date.now() - started).toBeLessThan(7000);
    expect(vi.mocked(priceStats).mock.calls.length).toBeLessThanOrEqual(2);
    expectSingleReads();
  } finally {
    vi.useRealTimers();
  }
});

it('does not wait through a second timeout for two simultaneous readers', async () => {
  const params = { slug: 'helado', zona: 'salto' };
  vi.mocked(priceStats).mockRejectedValue(new DOMException('catalog timeout', 'TimeoutError'));
  const [metadata, page] = await Promise.allSettled([zoneMetadata({ params: Promise.resolve(params) }), DishInZonePage({ params: Promise.resolve({ ...params }) })]);
  expect(metadata.status).toBe('fulfilled');
  expect(page).toMatchObject({ status: 'rejected', reason: { name: 'CatalogUnavailable' } });
  expect(priceStats).toHaveBeenCalledTimes(1);
  expectSingleReads();
});

function expectSingleReads() {
  for (const read of [searchProducts, searchPlaceProducts]) {
    const calls = vi.mocked(read).mock.calls.map((args) => JSON.stringify(args));
    expect(calls.length).toBeGreaterThan(0);
    expect.soft(calls).toEqual([...new Set(calls)]);
  }
}

it('shares the menu reads of a dish page and its metadata without mixing cities', async () => {
  vi.mocked(searchProducts).mockImplementation(async ({ city }) => iceCream(city!, city === 'salto' ? 320 : 410));
  for (const zona of ['salto', 'maldonado']) {
    const params = { slug: 'helado', zona };
    const [metadata, page] = await Promise.all([zoneMetadata({ params: Promise.resolve(params) }), DishInZonePage({ params: Promise.resolve({ ...params }) })]);
    const price = zona === 'salto' ? 320 : 410;
    expect(metadata.description).toContain(`$${price}`);
    expect(page.props.rows).toMatchObject([{ city: zona, price }]);
    expect(searchProducts).toHaveBeenCalledWith(expect.objectContaining({ city: zona }));
  }
  expect(priceStats).toHaveBeenCalledTimes(2);
  const other = await DishInZonePage({ params: Promise.resolve({ slug: 'chivito', zona: 'salto' }) });
  expect(other.props.dish.slug).toBe('chivito');
  expectSingleReads();

  request.clear();
  vi.mocked(searchProducts).mockResolvedValue(iceCream('salto', 390));
  const next = await DishInZonePage({ params: Promise.resolve({ slug: 'helado', zona: 'salto' }) });
  expect(next.props.rows).toMatchObject([{ city: 'salto', price: 390 }]);
});

it('shares nationwide menu reads when a curated page lists the cities', async () => {
  const slug = 'hamburguesa';
  await Promise.all([dishMetadata({ params: Promise.resolve({ slug }) }), DishPage({ params: Promise.resolve({ slug }) })]);
  expectSingleReads();
});

it('reuses nationwide menu pages when checking which cities of a rare dish have enough places to index', async () => {
  const dish = allDishPages().find((item) => !item.curated && item.appVendors >= 3 && item.vendors <= 20 && item.queries.length === 1)!;
  const product = { id: 'p1', name: [...dish.keys!][0], price: 350, section: null, description: null, image: null };
  const vendor = { id: 'v1', name: 'Local', city: 'salto', deliveryMethods: [], services: [] };
  vi.mocked(searchProducts).mockResolvedValueOnce({ items: [{ product, vendor }], page: 1, limit: 100, total: 1 } as unknown as ProductSearch);
  const page = await DishPage({ params: Promise.resolve({ slug: dish.slug }) });
  expect(page.props.rows).toHaveLength(1);
  expectSingleReads();
});

it('shares nationwide menu reads for a drink and its metadata separately from dish reads', async () => {
  const slug = 'coca-cola';
  const params = { slug: 'helado', zona: 'salto' };
  const [, drink, , dish] = await Promise.all([
    drinkMetadata({ params: Promise.resolve({ slug }) }),
    DrinkPage({ params: Promise.resolve({ slug }) }),
    zoneMetadata({ params: Promise.resolve(params) }),
    DishInZonePage({ params: Promise.resolve({ ...params }) }),
  ]);
  expect(drink.props.dish.slug).toBe('coca-cola');
  expect(dish.props.dish.slug).toBe('helado');
  expect(dish.props.rows).toEqual([]);
  expectSingleReads();
});
