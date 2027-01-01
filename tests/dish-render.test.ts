import { beforeEach, expect, it, vi } from 'vitest';
import DrinkPage, { generateMetadata as drinkMetadata } from '@/app/bebida/[slug]/page';
import DishPage, { generateMetadata as dishMetadata } from '@/app/plato/[slug]/page';
import DishInZonePage, { generateMetadata as zoneMetadata } from '@/app/plato/[slug]/[zona]/page';
import { searchPlaceProducts, searchProducts, type ProductSearch } from '@/lib/catalog';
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
    priceStats: async () => ({ overall: { vendors: 0 }, groups: [] }),
  };
});
vi.mock('@/lib/own-menus', () => ({ ownMenus: async () => new Map() }));

beforeEach(() => {
  request.clear();
  vi.clearAllMocks();
});

function expectSingleReads() {
  for (const read of [searchProducts, searchPlaceProducts]) {
    const calls = vi.mocked(read).mock.calls.map((args) => JSON.stringify(args));
    expect(calls.length).toBeGreaterThan(0);
    expect.soft(calls).toEqual([...new Set(calls)]);
  }
}

it('shares the menu reads of a dish page and its metadata without mixing cities', async () => {
  for (const zona of ['salto', 'maldonado']) {
    const params = { slug: 'helado', zona };
    await Promise.all([zoneMetadata({ params: Promise.resolve(params) }), DishInZonePage({ params: Promise.resolve({ ...params }) })]);
    expect(searchProducts).toHaveBeenCalledWith(expect.objectContaining({ city: zona }));
  }
  const other = await DishInZonePage({ params: Promise.resolve({ slug: 'chivito', zona: 'salto' }) });
  expect(other.props.dish.slug).toBe('chivito');
  expectSingleReads();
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

it('shares nationwide menu reads for a drink and its metadata', async () => {
  const slug = 'coca-cola';
  await Promise.all([drinkMetadata({ params: Promise.resolve({ slug }) }), DrinkPage({ params: Promise.resolve({ slug }) })]);
  expectSingleReads();
});
