import { beforeEach, describe, expect, it, vi } from 'vitest';

const searchPlaces = vi.fn();
const mapHours = vi.fn();
vi.mock('server-only', () => ({}));
vi.mock('@/lib/catalog', async (original) => ({ ...(await original<object>()), searchPlaces }));
vi.mock('@/lib/map-data', () => ({ mapHours }));

const ALWAYS = [{ start: 0, end: 7 * 24 * 60 }];
let openLists: typeof import('@/lib/open-places').openLists;

describe('openLists', () => {
  beforeEach(async () => {
    vi.resetModules();
    vi.useFakeTimers({ now: new Date('2027-01-04T15:00:00Z') });
    searchPlaces.mockReset().mockImplementation(async ({ kinds }: { kinds: string[] }) => ({ items: [{ id: `${kinds[0]}-1` }, { id: `${kinds[0]}-2` }] }));
    // The second place of each kind publishes no hours.
    mapHours.mockReset().mockImplementation(async (ids: string[]) => Object.fromEntries(ids.map((id) => [id, id.endsWith('1') ? ALWAYS : null])));
    ({ openLists } = await import('@/lib/open-places'));
  });

  it('lists only the places whose hours are known, and reads them once for many visits', async () => {
    const [first] = await Promise.all([openLists(), openLists(), openLists()]);
    expect(first.ok && first.value[0]).toEqual({ kind: 'restaurant', places: [{ place: { id: 'restaurant-1' }, intervals: ALWAYS }] });
    expect(searchPlaces).toHaveBeenCalledTimes(8);
  });

  it('answers old lists at once while they are read again', async () => {
    await openLists();
    vi.advanceTimersByTime(31 * 60_000);
    let finish = () => {};
    searchPlaces.mockImplementation(() => new Promise((resolve) => (finish = () => resolve({ items: [] }))));
    const old = await openLists();
    expect(old.ok && old.value[0].places).toHaveLength(1);
    expect(searchPlaces).toHaveBeenCalledTimes(16);
    finish();
  });

  it('does not keep a read that missed the hours of most places', async () => {
    await openLists();
    vi.advanceTimersByTime(31 * 60_000);
    mapHours.mockImplementation(async (ids: string[]) => Object.fromEntries(ids.map((id) => [id, id === 'carta:bar-1' ? ALWAYS : null])));
    await openLists();
    await vi.advanceTimersByTimeAsync(0);
    const lists = await openLists();
    expect(lists.ok && lists.value.filter(({ places }) => places.length > 0)).toHaveLength(8);
  });

  it('asks again after a failure, and keeps the good lists through it', async () => {
    searchPlaces.mockRejectedValueOnce(new Error('down'));
    expect((await openLists()).ok).toBe(false);
    expect((await openLists()).ok).toBe(true);
    vi.advanceTimersByTime(31 * 60_000);
    searchPlaces.mockRejectedValue(new Error('down'));
    expect((await openLists()).ok).toBe(true);
    await vi.advanceTimersByTimeAsync(0);
    expect((await openLists()).ok).toBe(true);
  });
});
