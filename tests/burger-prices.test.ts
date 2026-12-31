import { beforeEach, describe, expect, it, vi } from 'vitest';
import { priceStats, searchPlaceProducts, searchProducts, type ProductHit, type ProductQuery } from '@/lib/catalog';
import { dishByCity, dishLines, dishOffers, dishSummary, everyOffer, NATIONWIDE } from '@/lib/data';
import { getDish } from '@/lib/dish';
import { countryNumbers } from '@/lib/dish-facts';
import { dishNumbers } from '@/lib/dish-places';
import { parseMapState } from '@/lib/map';
import { mapPins } from '@/lib/map-data';

vi.mock('@/lib/catalog', async (original) => ({ ...(await original<object>()), priceStats: vi.fn(), searchProducts: vi.fn(), searchPlaceProducts: vi.fn() }));
vi.mock('@/lib/own-menus', () => ({ ownMenus: async () => new Map() }));

const burger = getDish('hamburguesa')!;
const city = { city: 'montevideo' };
const line = (name: string, price: number, id = name) =>
  ({
    product: { id: name, name, price, section: null, description: null, image: null },
    vendor: { id, name: id, ...city, lat: -34.9, lng: -56.16, deliveryMethods: [] },
  }) as unknown as ProductHit;

// The catalog excludes whole words anywhere in a name, including plurals.
const includesBun = /\btortugas?\b/i;
const matching = (lines: ProductHit[], query: ProductQuery) =>
  lines.filter(({ product }) => {
    if (query.exclude?.includes('tortuga') && includesBun.test(product.name)) return false;
    return !includesBun.test(query.q ?? '') || includesBun.test(product.name);
  });

function catalog(lines: ProductHit[]) {
  vi.mocked(searchProducts).mockImplementation(async (query) => {
    const { limit = 100, page = 1, perVendor = 20, vendorId } = query;
    const counts = new Map<string, number>();
    const pool = matching(lines, query).filter(({ vendor }) => {
      if (vendorId && !vendorId.split(',').includes(vendor.id)) return false;
      const n = counts.get(vendor.id) ?? 0;
      counts.set(vendor.id, n + 1);
      return n < perVendor;
    });
    return { items: pool.slice((page - 1) * limit, page * limit), total: pool.length, page, limit };
  });
  vi.mocked(priceStats).mockImplementation(async (query) => {
    const prices = matching(lines, query).map(({ product }) => product.price!);
    const overall = {
      vendors: prices.length,
      products: prices.length,
      min: prices[0] ?? null,
      median: prices.at(Math.floor(prices.length / 2)) ?? null,
      max: prices.at(-1) ?? null,
      avg: null,
    };
    return { overall, groups: [{ ...city, ...overall }] };
  });
}

const bun = line('Tortuga Para Hamburguesa', 32);
const buns = line('Tortugas de hamburguesa (4 unidades)', 103);
const cheese = line('Hamburguesa con Queso', 129);

describe('hamburger prices', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(searchPlaceProducts).mockResolvedValue({ items: [], total: 0, page: 1, limit: 100 });
  });

  it('uses the first listed burger when the aggregate still starts with another rejected line', async () => {
    // Montevideo, 2026-12-31. Even without the two tortugas the raw minimum was $90.
    catalog([bun, line('Pan con hamburguesa', 90), buns, cheese]);
    const offers = await dishOffers(burger, city);
    expect(offers.ok && offers.value.hits).toEqual([cheese]);
    expect(offers.ok && dishNumbers(offers.value, []).from).toBe(129);
    expect(await dishSummary(burger, city)).toMatchObject({ min: 129 });
  });

  it('keeps a burger served in a tortuga on the menu and on the map', async () => {
    const meal = line('Hamburguesa en pan tortuga', 140);
    catalog([bun, buns, meal]);
    const [lines, map] = await Promise.all([dishLines(burger, city), mapPins(parseMapState({ plato: burger.slug }))]);
    expect(lines).toEqual({ ok: true, value: [meal] });
    expect(map.ok && map.value.pins.map((pin) => [pin.product, pin.price])).toEqual([['Hamburguesa en pan tortuga', 140]]);
    expect(await dishSummary(burger, city)).toMatchObject({ min: 140, median: 140, vendors: 1 });
    expect(await dishByCity(burger)).toMatchObject({ ok: true, value: { groups: [{ ...city, vendors: 1, min: 140, median: 140 }] } });
  });

  it('finds the burger at a place that also sells buns for less', async () => {
    const meal = line('Hamburguesa en pan tortuga', 140, 'local');
    const other = line('Hamburguesa doble', 200, 'otro');
    catalog([line('Tortuga para hamburguesa', 32, 'local'), line('Pan de hamburguesa', 45, 'local'), line('Pan casero para hamburguesa', 75, 'local'), meal, other]);
    expect(await dishSummary(burger, city)).toMatchObject({ min: 140, median: 170, vendors: 2 });
    expect(await everyOffer(burger, city)).toEqual({ ok: true, value: [meal, other] });
    const map = await mapPins(parseMapState({ plato: burger.slug }));
    expect(map.ok && map.value.pins.map((pin) => pin.price)).toEqual([140, 200]);
    expect(map.ok && map.value.total).toBe(2);
  });

  it('counts no bakery among sellers and quotes no burger price for bread alone', async () => {
    catalog([bun, buns]);
    expect(await dishSummary(burger, city)).toMatchObject({ min: null, median: null, vendors: 0 });
    expect(await dishByCity(burger)).toMatchObject({ ok: true, value: { groups: [] } });
  });

  it('keeps the full sample and median but never quotes an add-on in the country description', async () => {
    const rest = Array.from({ length: 745 }, (_, i) => line('Hamburguesa doble', i < 200 ? 300 : 485, String(i)));
    catalog([line('Ciboullette a mi hamburguesa', 30), bun, buns, cheese, ...rest]);
    vi.mocked(priceStats).mockResolvedValue({ overall: { vendors: 746, products: 3196, min: 30, median: 485, max: 3400, avg: 508.92 }, groups: [] });
    expect(await dishSummary(burger, NATIONWIDE)).toMatchObject({ min: 129, vendors: 746, median: 485 });
    expect(await countryNumbers(burger)).toMatchObject({ from: 129 });
  });

  it('does not quote a median from the cheap end of an oversized sample', async () => {
    catalog(Array.from({ length: 3000 }, (_, i) => line('Hamburguesa doble', 180 + i, String(i))));
    expect(await dishSummary(burger, city)).toBeNull();
    expect(await dishByCity(burger)).toMatchObject({ ok: true, value: { complete: false } });
  });

  it('does not count a missing batch of second choices as checked', async () => {
    catalog([bun, cheese]);
    const read = vi.mocked(searchProducts).getMockImplementation()!;
    vi.mocked(searchProducts).mockImplementation(async (query) => {
      const result = await read(query);
      return query.vendorId ? { ...result, items: [] } : result;
    });
    expect(await dishSummary(burger, city)).toBeNull();
  });

  it('reports a partial sample when five rejected lines can still hide a burger', async () => {
    const bread = Array.from({ length: 5 }, (_, i) => line('Tortuga para hamburguesa x' + (i + 1), 30 + i, 'panaderia'));
    catalog([...bread, line('Hamburguesa al pan', 125, 'panaderia'), cheese]);
    expect(await dishSummary(burger, city)).toBeNull();
    expect(await mapPins(parseMapState({ plato: burger.slug }))).toMatchObject({ ok: true, value: { truncated: true } });
  });
});
