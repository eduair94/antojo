import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as catalog from '@/lib/catalog';
import { CatalogUnavailable } from '@/lib/keep-last-good';
import sitemap from '@/app/sitemap';

vi.mock('@/lib/catalog', async (original) => ({
  ...(await original<typeof catalog>()),
  cities: vi.fn(),
  placeFacets: vi.fn(),
  searchPlaces: vi.fn(),
  vendorsWithMenu: vi.fn(),
  zones: vi.fn(),
}));

const mocked = vi.mocked(catalog);
const branch = (id: string, menuProducts = 10) => ({ id, menuProducts }) as catalog.Vendor;
const listing = <T>(items: T[], page = 1): catalog.Page<T> => ({ items, total: items.length, page, limit: 100 });
const paths = async () => (await sitemap()).map((entry) => new URL(entry.url).pathname);

describe('sitemap', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mocked.cities.mockResolvedValue({ items: [] });
    mocked.placeFacets.mockResolvedValue({ cities: [] } as unknown as catalog.PlaceFacets);
    mocked.searchPlaces.mockResolvedValue(listing([{ id: '12298617630734394155', name: 'Panificadora de Vila' } as catalog.Place]));
    mocked.vendorsWithMenu.mockResolvedValue(listing([branch('482482')]));
    mocked.zones.mockResolvedValue({ items: [{ id: 'montevideo', kind: 'city', name: 'Montevideo', city: 'montevideo' } as catalog.Zone] });
  });

  it('lists every branch with a menu, across the pages of the listing', async () => {
    const first = Array.from({ length: 100 }, (_, index) => branch(`${1000 + index}`));
    mocked.vendorsWithMenu.mockImplementation(async ({ page = 1 } = {}) => listing(page === 1 ? first : [branch('482482')], page));
    const listed = (await paths()).filter((path) => path.startsWith('/local/'));
    expect(listed).toHaveLength(101);
    expect(listed).toContain('/local/482482');
  });

  it('leaves out a branch whose menu is empty: its page is noindex', async () => {
    mocked.vendorsWithMenu.mockResolvedValue(listing([branch('1', 0), branch('2')]));
    expect((await paths()).filter((path) => path.startsWith('/local/'))).toEqual(['/local/2']);
  });

  it('lists a kind of place in a city once it has enough places', async () => {
    mocked.searchPlaces.mockResolvedValue(listing(Array.from({ length: 5 }, (_, id) => ({ id: `${id + 1}`, name: 'Bar', city: 'salto', kind: 'bar' }) as catalog.Place)));
    expect(await paths()).toContain('/restaurantes/salto/bares');
  });

  it('lists a cuisine in a city once it has enough restaurants', async () => {
    const chinese = (total: number) =>
      listing(Array.from({ length: total }, (_, id) => ({ id: `${id + 1}`, name: 'Wok', city: 'montevideo', kind: 'restaurant', category: 'Restaurante chino' }) as catalog.Place));
    mocked.searchPlaces.mockResolvedValue(chinese(5));
    expect(await paths()).toContain('/cocina/china/montevideo');
    mocked.searchPlaces.mockResolvedValue(chinese(4));
    expect(await paths()).not.toContain('/cocina/china/montevideo');
  });

  it('lists a chain once enough of its branches have a menu', async () => {
    const grido = (id: string, menuProducts = 10) => ({ ...branch(id, menuProducts), name: `Grido ${id}` });
    mocked.vendorsWithMenu.mockResolvedValue(listing([grido('1'), grido('2'), grido('3', 0)]));
    expect((await paths()).filter((path) => path.startsWith('/cadena'))).toEqual([]);
    mocked.vendorsWithMenu.mockResolvedValue(listing([grido('1'), grido('2'), grido('3')]));
    expect((await paths()).filter((path) => path.startsWith('/cadena'))).toEqual(['/cadenas', '/cadena/grido']);
  });

  it('keeps the places to eat', async () => {
    expect(await paths()).toContain('/restaurante/panificadora-de-vila-12298617630734394155');
  });

  it.each(['cities', 'placeFacets', 'searchPlaces', 'vendorsWithMenu', 'zones'] as const)(
    'keeps the last sitemap when %s fails, instead of dropping its pages for a day',
    async (read) => {
      mocked[read].mockRejectedValue(new Error('Catalog API 502'));
      await expect(sitemap()).rejects.toThrow(CatalogUnavailable);
    },
  );
});
