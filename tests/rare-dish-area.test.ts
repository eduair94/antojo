import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlaceProductHit, ProductHit, ProductQuery, Zone } from '@/lib/catalog';
import type { Dish } from '@/lib/dish';

const searchProducts = vi.fn();
const searchPlaceProducts = vi.fn();
const zones = vi.fn();
vi.mock('@/lib/catalog', async (original) => ({ ...(await original<object>()), searchProducts, searchPlaceProducts, zones }));

const { NATIONWIDE, dishByCity, dishCartaLines, dishLines, dishSummary, thinAreas } = await import('@/lib/data');
const { getDish, allDishPages } = await import('@/lib/dish');
const { hitsIn } = await import('@/lib/sub-area');

const FIGURITA = { id: 'montevideo/la-figurita', name: 'La Figurita', kind: 'suburb', city: 'montevideo', lat: -34.8768, lng: -56.1767 } satisfies Zone;
/** A dish of the classifier, with one of its own product names so a line counts as it. */
const rare: Dish = { ...getDish(allDishPages().find((dish) => !dish.curated && dish.appVendors >= 3 && dish.vendors <= 20 && dish.queries.length === 1)!.slug)!, exclude: [] };
const name = [...rare.keys!][0];

const line = (vendor: string, city: string, lat: number, lng: number) =>
  ({
    product: { id: `p${vendor}`, name, price: 300, section: null, description: null, image: null },
    vendor: { id: vendor, name: vendor, city, lat, lng, distanceMeters: null, deliveryMethods: [], services: [] },
  }) as unknown as ProductHit;
const COUNTRY = [line('near', 'montevideo', -34.8789, -56.1767), line('far', 'montevideo', -34.92, -56.15), line('salto', 'salto', -31.39, -57.96)];

describe('a rare dish in one area', () => {
  beforeEach(() => {
    searchProducts.mockReset().mockImplementation(async ({ limit }: ProductQuery) => ({ items: COUNTRY, total: 3, page: 1, limit }));
    searchPlaceProducts.mockReset().mockResolvedValue({ items: [], total: 0, page: 1, limit: 100 });
    zones.mockReset().mockResolvedValue({ items: [FIGURITA] });
  });
  const vendors = async (dish: Dish, location: object) => {
    const read = await dishLines(dish, location);
    return read.ok ? read.value.map(({ vendor }) => [vendor.id, vendor.distanceMeters]) : 'failed';
  };

  it("is cut out of the country's answer, with its distances", async () => {
    expect(await vendors(rare, { zone: FIGURITA.id, radiusKm: 2 })).toEqual([['near', 234]]);
    expect(await vendors(rare, { city: 'salto' })).toEqual([['salto', null]]);
    for (const [query] of searchProducts.mock.calls) expect(query).not.toHaveProperty('zone');
    for (const [query] of searchProducts.mock.calls) expect(query).not.toHaveProperty('city');
  });

  it('asks the catalog when many places sell the dish, the country does not fit or the zone is unknown', async () => {
    await vendors({ ...rare, vendors: 500 }, { city: 'salto' });
    expect(searchProducts).toHaveBeenLastCalledWith(expect.objectContaining({ city: 'salto' }));
    await vendors(rare, { zone: 'montevideo/unknown', radiusKm: 2 });
    expect(searchProducts).toHaveBeenLastCalledWith(expect.objectContaining({ zone: 'montevideo/unknown' }));
    searchProducts.mockImplementation(async ({ limit }: ProductQuery) => ({ items: Array(100).fill(COUNTRY[0]), total: 5000, page: 1, limit }));
    searchProducts.mockClear();
    await vendors(rare, { city: 'montevideo' });
    expect(searchProducts.mock.calls.filter(([query]) => !query.city)).toHaveLength(1); // one look at the country, not every page
    expect(searchProducts).toHaveBeenLastCalledWith(expect.objectContaining({ city: 'montevideo' }));
  });

  it('tells the areas whose page is too thin to be indexed, without asking the catalog for each', async () => {
    const own = {
      product: { id: 'own', name, price: 280, currency: 'UYU' },
      place: { id: '9', name: 'Fonda', kind: 'restaurant', city: 'salto', lat: -31.4, lng: -57.9, vendorIds: [] },
    } as unknown as PlaceProductHit;
    const salto = [1, 2].map((n) => line(`salto${n}`, 'salto', -31.39, -57.96));
    searchProducts.mockImplementation(async ({ limit }: ProductQuery) => ({ items: [...COUNTRY.slice(0, 2), ...salto], total: 4, page: 1, limit }));
    searchPlaceProducts.mockResolvedValue({ items: [own], total: 1, page: 1, limit: 100 });
    const areas = [
      { slug: 'salto', location: { city: 'salto' } }, // two on the app and one own menu
      { slug: 'montevideo', location: { city: 'montevideo' } },
      { slug: 'la-figurita', location: { zone: FIGURITA.id, radiusKm: 2 } },
    ];
    expect([...(await thinAreas({ ...rare }, areas))]).toEqual(['montevideo', 'la-figurita']);
    for (const [query] of [...searchProducts.mock.calls, ...searchPlaceProducts.mock.calls]) expect(query).not.toHaveProperty('city');
  });

  it('calls no area thin when the own menus did not answer, the country was cut or many places sell it', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const areas = [{ slug: 'salto', location: { city: 'salto' } }];
    expect((await thinAreas({ ...rare, vendors: 500 }, areas)).size).toBe(0);
    searchPlaceProducts.mockRejectedValue(new Error('timeout'));
    expect((await thinAreas({ ...rare }, areas)).size).toBe(0);
    searchPlaceProducts.mockResolvedValue({ items: [], total: 0, page: 1, limit: 100 });
    expect((await thinAreas({ ...rare }, areas)).size).toBe(1);
    searchProducts.mockImplementation(async ({ limit }: ProductQuery) => ({ items: Array(100).fill(COUNTRY[0]), total: 5000, page: 1, limit }));
    expect((await thinAreas({ ...rare }, areas)).size).toBe(0);
  });

  it('has no price summary when only the cheapest pages were read', async () => {
    const many = { ...rare, vendors: 500 };
    expect(await dishSummary(many, { city: 'montevideo' })).toMatchObject({ vendors: 3, median: 300 });
    searchProducts.mockImplementation(async ({ limit }: ProductQuery) => ({ items: Array(100).fill(COUNTRY[0]), total: 5000, page: 1, limit }));
    expect(await dishSummary({ ...many }, { city: 'montevideo' })).toBeNull();
  });

  it('says whether the count of each city comes from every line', async () => {
    expect(await dishByCity(rare)).toMatchObject({
      ok: true,
      value: {
        complete: true,
        groups: [
          { city: 'montevideo', vendors: 2 },
          { city: 'salto', vendors: 1 },
        ],
      },
    });
    // "Rolls de sushi" is curated but counts its own rows ("roll": 582 lines on 2026-12-26, 600 fit): past that its cities are cut too.
    const rolls = getDish('rolls-de-sushi')!;
    const roll = { ...COUNTRY[0], product: { ...COUNTRY[0].product, name: 'Sushi roll' } };
    searchProducts.mockImplementation(async ({ limit }: ProductQuery) => ({ items: Array(100).fill(roll), total: 1450, page: 1, limit }));
    expect(await dishByCity(rolls)).toMatchObject({ ok: true, value: { complete: false } });
  });

  it('reads one or two pages more when that makes the answer whole', async () => {
    const pages = 8;
    searchProducts.mockImplementation(async ({ limit, page = 1 }: ProductQuery) => ({ items: Array(page < pages ? 100 : 50).fill(COUNTRY[0]), total: 750, page, limit }));
    expect(await dishSummary({ ...rare, vendors: 500 }, { city: 'montevideo' })).toMatchObject({ vendors: 1 });
    expect(searchProducts).toHaveBeenCalledTimes(pages);
  });

  it('asks once when the catalog is down', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    searchProducts.mockRejectedValue(new Error('timeout'));
    expect(await vendors(rare, { city: 'salto' })).toBe('failed');
    expect(searchProducts).toHaveBeenCalledTimes(rare.queries.length);
  });

  it("cuts the places' own menus the same way", async () => {
    const own = (id: string, city: string) =>
      ({
        product: { id, name, price: 300, currency: 'UYU', section: null, description: null },
        place: { id, name: id, city, lat: -34.9, lng: -56.1, vendorIds: [] },
      }) as unknown as PlaceProductHit;
    searchPlaceProducts.mockResolvedValue({ items: [own('a', 'montevideo'), own('b', 'salto')], total: 2, page: 1, limit: 100 });
    expect((await dishCartaLines(rare, { city: 'salto' })).map(({ place }) => place?.id)).toEqual(['b']);
    expect(searchPlaceProducts.mock.calls[0][0]).not.toHaveProperty('city');
    expect(await dishCartaLines(rare, NATIONWIDE)).toHaveLength(2);
  });
});

describe('hitsIn', () => {
  it('leaves out a place with no point around a barrio, not in a city', () => {
    const nowhere = { ...COUNTRY[0], vendor: { ...COUNTRY[0].vendor, lat: null, lng: null } };
    expect(hitsIn({ center: FIGURITA, radiusKm: 2 }, [nowhere])).toEqual([]);
    expect(hitsIn({ city: 'montevideo' }, [nowhere])).toHaveLength(1);
  });
});
