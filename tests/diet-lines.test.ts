import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProductHit } from '@/lib/catalog';

const searchProducts = vi.fn();
const searchPlaceProducts = vi.fn();
vi.mock('server-only', () => ({}));
vi.mock('@/lib/catalog', () => ({ searchProducts, searchPlaceProducts }));
vi.mock('@/lib/data', () => ({
  attempt: async (work: () => Promise<unknown>) => {
    try {
      return { ok: true, value: await work() };
    } catch {
      return { ok: false, error: 'No contesta' };
    }
  },
}));

const branch = (id: string, name: string) => ({ id, name, lat: null, lng: null }) as unknown as ProductHit['vendor'];
const none = { items: [], total: 0 };

describe('menusFor', () => {
  beforeEach(() => {
    vi.resetModules();
    searchProducts.mockReset().mockResolvedValue(none);
    searchPlaceProducts.mockReset().mockResolvedValue(none);
  });

  it('asks nothing for the other diets', async () => {
    const { menusFor } = await import('@/lib/diet-lines');
    const shown = await menusFor(['vegano', 'vegetariano']);
    expect(shown.ok && shown.value({ vendor: branch('1', 'Tito') })).toBe(true);
    expect(searchProducts).not.toHaveBeenCalled();
  });

  it('leaves out the menus that warn when gluten free is one of them, in one read for everybody', async () => {
    searchProducts.mockResolvedValue({
      items: [{ product: { id: 'a', name: 'Brownie sin gluten', section: null, description: 'No apto celíacos' }, vendor: branch('1', 'Tito') }],
      total: 1,
    });
    const { menusFor } = await import('@/lib/diet-lines');
    const [shown] = await Promise.all([menusFor(['vegano', 'sin-tacc']), menusFor(['sin-tacc'])]);
    const calls = searchProducts.mock.calls.length;
    expect(shown.ok && [shown.value({ vendor: branch('1', 'Tito') }), shown.value({ vendor: branch('2', 'Lola') })]).toEqual([false, true]);
    await menusFor(['sin-tacc']);
    expect(searchProducts).toHaveBeenCalledTimes(calls);
    expect(searchProducts.mock.calls.every(([query]) => query.match === 'full')).toBe(true);
  });

  it('is a failure, not a yes, when the catalog does not say who warns', async () => {
    searchPlaceProducts.mockRejectedValue(new Error('down'));
    const { menusFor } = await import('@/lib/diet-lines');
    expect((await menusFor(['sin-tacc'])).ok).toBe(false);
  });
});
