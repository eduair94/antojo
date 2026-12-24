import { afterEach, describe, expect, it, vi } from 'vitest';
import { CatalogError, place, vendorMenu } from '../lib/catalog';
import { foodLines } from '../lib/tops/live';

vi.mock('../lib/catalog', async (original) => ({ ...(await original<typeof import('../lib/catalog')>()), place: vi.fn(), vendorMenu: vi.fn() }));

const entry = { vendorIds: ['1', '2'], placeIds: ['p'], products: [] };
const read = () => foodLines(entry, { food: 'hamburguesa', categories: ['hamburguesas'] });
const menu = (...names: string[]) => ({ items: names.map((name) => ({ name, price: 500, image: null, mostOrdered: false })) }) as never;

afterEach(() => vi.resetAllMocks());

describe('the menu lines of a ranked place', () => {
  it('come from the first menu that has the food', async () => {
    vi.mocked(vendorMenu).mockResolvedValueOnce(menu('Coca Cola')).mockResolvedValueOnce(menu('Hamburguesa con queso', 'Coca Cola'));
    expect((await read()).map(({ name }) => name)).toEqual(['Hamburguesa con queso']);
  });

  it('fail when a menu could not be read and no other has it: the page then keeps its last prices', async () => {
    vi.mocked(vendorMenu).mockRejectedValue(new CatalogError(530, 'tunnel down'));
    vi.mocked(place).mockResolvedValue({ menu: null } as never);
    await expect(read()).rejects.toThrow('tunnel down');
  });

  it('are none when the menus are gone or do not have it', async () => {
    vi.mocked(vendorMenu).mockRejectedValueOnce(new CatalogError(404, 'no such vendor')).mockResolvedValueOnce(menu('Coca Cola'));
    vi.mocked(place).mockResolvedValue({ menu: null } as never);
    expect(await read()).toEqual([]);
  });
});
