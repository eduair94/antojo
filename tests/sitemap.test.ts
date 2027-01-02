import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as catalog from '@/lib/catalog';
import { CatalogUnavailable } from '@/lib/keep-last-good';
import sitemap from '@/app/sitemap';
import type { DietPlace } from '@/lib/diet-places';
import { dietPlaceLists } from '@/lib/diet-reads';

vi.mock('@/lib/diet-reads', () => ({ dietPlaceLists: vi.fn() }));
const diets = (vegano: DietPlace[]) => vi.mocked(dietPlaceLists).mockResolvedValue({ ok: true, value: { vegano, vegetariano: [], 'sin-tacc': [] } });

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
/** The catalog lists shops only when asked by kind: `shops` answer that second listing. */
const places = (toEat: catalog.Page<catalog.Place>, shops: catalog.Place[] = []) => mocked.searchPlaces.mockImplementation(async (query) => (query.kinds ? listing(shops) : toEat));
const paths = async () => (await sitemap()).map((entry) => new URL(entry.url).pathname);

describe('sitemap', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mocked.cities.mockResolvedValue({ items: [] });
    diets([]);
    mocked.placeFacets.mockResolvedValue({ cities: [] } as unknown as catalog.PlaceFacets);
    places(listing([{ id: '12298617630734394155', name: 'Panificadora de Vila', vendorIds: ['482482'] } as catalog.Place]));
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
    places(listing(Array.from({ length: 5 }, (_, id) => ({ id: `${id + 1}`, name: 'Bar', city: 'salto', kind: 'bar', vendorIds: [] as string[] }) as catalog.Place)));
    expect(await paths()).toContain('/restaurantes/salto/bares');
  });

  it('lists the places of each diet, and a city once it has enough of them', async () => {
    const inCities = (salto: number) => [...Array<string>(salto).fill('salto'), 'melo'].map((city) => ({ city }) as DietPlace);
    diets(inCities(5));
    expect((await paths()).filter((path) => /^\/(sin-gluten|vegetariano|vegano)/.test(path))).toEqual(['/vegano', '/vegano/salto', '/vegetariano', '/sin-gluten']);
    diets(inCities(4));
    expect(await paths()).not.toContain('/vegano/salto');
  });

  it('lists a cuisine in a city once it has enough restaurants', async () => {
    const chinese = (total: number) =>
      listing(
        Array.from(
          { length: total },
          (_, id) => ({ id: `${id + 1}`, name: 'Wok', city: 'montevideo', kind: 'restaurant', category: 'Restaurante chino', vendorIds: [] as string[] }) as catalog.Place,
        ),
      );
    places(chinese(5));
    expect(await paths()).toContain('/cocina/china/montevideo');
    places(chinese(4));
    expect(await paths()).not.toContain('/cocina/china/montevideo');
  });

  it('lists the liquor stores too, which the catalog leaves out of the places to eat', async () => {
    const shops = Array.from(
      { length: 5 },
      (_, id) => ({ id: `90${id}`, name: 'Vinoteca', city: 'salto', kind: 'liquor_store', menuItems: 3, vendorIds: [] as string[] }) as catalog.Place,
    );
    places(listing([]), shops);
    expect(await paths()).toEqual(expect.arrayContaining(['/restaurante/vinoteca-900', '/restaurantes/salto/licorerias']));
  });

  it('lists a chain once enough of its branches have a menu', async () => {
    const grido = (id: string, menuProducts = 10) => ({ ...branch(id, menuProducts), name: `Grido ${id}` });
    mocked.vendorsWithMenu.mockResolvedValue(listing([grido('1'), grido('2'), grido('3', 0)]));
    expect((await paths()).filter((path) => path.startsWith('/cadena'))).toEqual([]);
    mocked.vendorsWithMenu.mockResolvedValue(listing([grido('1'), grido('2'), grido('3')]));
    expect((await paths()).filter((path) => path.startsWith('/cadena'))).toEqual(['/cadenas', '/cadena/grido']);
  });

  it('leaves out a place without a menu and off the app, and still counts it in the page of its kind', async () => {
    places(
      listing(Array.from({ length: 5 }, (_, id) => ({ id: `${id + 1}`, name: 'Bar', city: 'salto', kind: 'bar', menuItems: id, vendorIds: [] as string[] }) as catalog.Place)),
    );
    const listed = await paths();
    expect(listed.filter((path) => path.startsWith('/restaurante/'))).toEqual(['/restaurante/bar-2', '/restaurante/bar-3', '/restaurante/bar-4', '/restaurante/bar-5']);
    expect(listed).toContain('/restaurantes/salto/bares');
  });

  it('lists the news page, its notes and who makes the site', async () => {
    expect(await paths()).toEqual(expect.arrayContaining(['/novedades', '/descuentos-con-tarjeta', '/acerca', '/contacto', '/terminos']));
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
