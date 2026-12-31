import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProductHit } from '@/lib/catalog';

const searchProducts = vi.fn();
const searchPlaceProducts = vi.fn();
vi.mock('server-only', () => ({}));
vi.mock('@/lib/catalog', () => ({ searchProducts, searchPlaceProducts, catalogAsPage: (work: () => unknown) => work() }));
vi.mock('@/lib/diet-places', () => ({ LINES_PER_PLACE: 20 }));

const line = (id: string, name: string, description = '') =>
  ({ product: { id: name, name: 'Brownie sin gluten', section: null, description }, vendor: { id, name, lat: null, lng: null } }) as unknown as ProductHit;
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
    expect(shown.ok && shown.value(line('1', 'Tito', 'No apto celíacos'))).toBe(true);
    expect(searchProducts).not.toHaveBeenCalled();
  });

  it('leaves out the menus that warn when gluten free is one of them, in one read for everybody', async () => {
    searchProducts.mockResolvedValue({ items: [line('1', 'Tito', 'No apto celíacos')], total: 1 });
    const { menusFor } = await import('@/lib/diet-lines');
    const [shown] = await Promise.all([menusFor(['vegano', 'sin-tacc']), menusFor(['sin-tacc'])]);
    const calls = searchProducts.mock.calls.length;
    expect(shown.ok && [line('1', 'Tito'), line('2', 'Lola'), line('3', 'Ana', 'Puede contener trazas de gluten')].map(shown.value)).toEqual([false, true, false]);
    await menusFor(['sin-tacc']);
    expect(searchProducts).toHaveBeenCalledTimes(calls);
    expect(searchProducts.mock.calls.every(([query]) => query.match === 'full')).toBe(true);
  });

  it('is a failure, not a yes, when the catalog does not say who warns', async () => {
    searchPlaceProducts.mockRejectedValue(new Error('down'));
    const { menusFor } = await import('@/lib/diet-lines');
    expect((await menusFor(['sin-tacc'])).ok).toBe(false);
  });

  it('takes an empty answer for no answer', async () => {
    const { menusFor } = await import('@/lib/diet-lines');
    expect((await menusFor(['sin-tacc'])).ok).toBe(false);
  });
});

describe('kitchensRead', () => {
  beforeEach(() => {
    vi.resetModules();
    searchProducts.mockReset().mockResolvedValue(none);
    searchPlaceProducts.mockReset().mockResolvedValue(none);
  });

  it('says which businesses warn, also on another line than the one asked about', async () => {
    searchProducts.mockResolvedValue({ items: [line('1', 'Tito', 'No apto celíacos')], total: 1 });
    const { kitchensRead } = await import('@/lib/diet-lines');
    expect([line('1', 'Tito'), line('2', 'Lola')].map(await kitchensRead())).toEqual(['warns', undefined]);
  });

  it('knows nothing when the catalog does not say who warns', async () => {
    const { kitchensRead } = await import('@/lib/diet-lines');
    expect((await kitchensRead())(line('2', 'Lola'))).toBe('unread');
  });
});

describe('keptRead', () => {
  const MINUTE = 60_000;
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('after half an hour answers with the last one and reads again behind', async () => {
    const { keptRead } = await import('@/lib/diet-lines');
    let arrive = (_: string) => {};
    const read = vi
      .fn<() => Promise<string>>()
      .mockResolvedValueOnce('first')
      .mockImplementationOnce(() => new Promise((resolve) => (arrive = resolve)));
    const ask = keptRead(read);
    expect(await ask()).toEqual({ ok: true, value: 'first' });
    vi.advanceTimersByTime(31 * MINUTE);
    expect(await ask()).toEqual({ ok: true, value: 'first' });
    expect(await ask()).toEqual({ ok: true, value: 'first' });
    arrive('second');
    await vi.advanceTimersByTimeAsync(0);
    expect(await ask()).toEqual({ ok: true, value: 'second' });
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('waits when the last one is too old, and keeps it if the read fails', async () => {
    const { keptRead } = await import('@/lib/diet-lines');
    const read = vi.fn<() => Promise<string>>().mockResolvedValueOnce('first').mockResolvedValueOnce('second').mockRejectedValue(new Error('down'));
    const ask = keptRead(read);
    await ask();
    vi.advanceTimersByTime(7 * 60 * MINUTE);
    expect(await ask()).toEqual({ ok: true, value: 'second' });
    vi.advanceTimersByTime(7 * 60 * MINUTE);
    expect(await ask()).toEqual({ ok: true, value: 'second' });
  });
});
