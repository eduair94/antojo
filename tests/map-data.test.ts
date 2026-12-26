import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProductHit, ProductQuery } from '@/lib/catalog';

const searchProducts = vi.fn();
const searchPlaceProducts = vi.fn();
vi.mock('@/lib/catalog', async (original) => ({ ...(await original<object>()), searchProducts, searchPlaceProducts }));
vi.mock('@/lib/own-menus', () => ({ ownMenus: async () => new Map() }));

const { mapPins } = await import('@/lib/map-data');
const { parseMapState } = await import('@/lib/map');
const { getDish, withKinds } = await import('@/lib/dish');

const line = (vendor: string, name: string, price: number) =>
  ({
    product: { id: `${vendor}-${name}`, name, price, section: null, description: null, image: null },
    vendor: { id: vendor, name: vendor, lat: -34.9, lng: -56.16, distanceMeters: 100, deliveryMethods: [] },
  }) as unknown as ProductHit;

/** Answers like the catalog: name search, the cheapest `perVendor` lines of each place, in pages. */
function catalogOf(lines: ProductHit[]) {
  searchProducts.mockImplementation(async ({ q, perVendor = Infinity, page = 1, limit = 24 }: ProductQuery) => {
    const taken = new Map<string, number>();
    const found = lines
      .filter(({ product }) => product.name.toLowerCase().includes(q!.replace(/s$/, '')))
      .sort((a, b) => a.product.price! - b.product.price!)
      .filter(({ vendor }) => {
        taken.set(vendor.id, (taken.get(vendor.id) ?? 0) + 1);
        return taken.get(vendor.id)! <= perVendor;
      });
    return { items: found.slice((page - 1) * limit, page * limit), total: found.length, page, limit };
  });
}
const pinsOf = async (plato: string) => {
  const read = await mapPins(parseMapState({ plato }));
  if (!read.ok) throw new Error('failed');
  return read.value;
};

describe('the map of a dish', () => {
  beforeEach(() => {
    searchProducts.mockReset();
    searchPlaceProducts.mockReset().mockResolvedValue({ items: [], total: 0, page: 1, limit: 100 });
  });

  it('shows a place whose cheapest line of the search is another dish', async () => {
    catalogOf([line('a', 'Empanada de chivito', 90), line('a', 'Chivito', 450)]);
    const { pins } = await pinsOf('chivito');
    expect(pins.map(({ id, price }) => [id, price])).toEqual([['app:a', 450]]);
  });

  it('counts the kinds of a dish named with one word, with the line on the pin', async () => {
    catalogOf([line('a', 'Chivito canadiense', 600), line('b', 'Chivito al pan', 500), line('c', 'Empanada de chivito', 90)]);
    const { pins } = await pinsOf('chivito');
    expect(pins.map(({ id, product }) => [id, product]).sort()).toEqual([
      ['app:a', 'Chivito canadiense'],
      ['app:b', 'Chivito al pan'],
    ]);
  });

  it('reads the further pages of the main search although the dish has several searches', async () => {
    expect(getDish('chivito')!.queries.length).toBeGreaterThan(3);
    catalogOf(Array.from({ length: 450 }, (_, index) => line(`v${index}`, 'Chivito', 400 + index)));
    const { pins, truncated } = await pinsOf('chivito');
    expect(pins).toHaveLength(450);
    expect(truncated).toBe(false);
  });

  it('asks once for a word and its plural', async () => {
    expect(getDish('milanesa')!.queries).toEqual(expect.arrayContaining(['milanesa', 'milanesas']));
    catalogOf([line('a', 'Milanesa', 450)]);
    await pinsOf('milanesa');
    const asked = searchProducts.mock.calls.map(([query]) => query.q);
    expect(asked).toContain('milanesa');
    expect(asked).not.toContain('milanesas');
  });
});

describe('withKinds', () => {
  it('adds the kinds of the same type of food, never a dish that only contains the word', () => {
    const keys = withKinds(getDish('torta')!).keys!;
    expect(keys.has('torta de chocolate')).toBe(true);
    expect(keys.has('torta frita')).toBe(false);
    expect(withKinds(getDish('chivito')!).keys!.has('empanada de chivito')).toBe(false);
  });

  it('leaves a dish with a longer name, or a hand-written one, as it is', () => {
    const longer = getDish('milanesa-de-pollo')!;
    expect(withKinds(longer)).toBe(longer);
    const curated = getDish('chivito-al-pan')!;
    expect(withKinds(curated)).toBe(curated);
  });
});
