import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as catalog from '@/lib/catalog';
import { zonePlaces } from '@/lib/zone-places';

vi.mock('@/lib/catalog', async (original) => ({ ...(await original<typeof catalog>()), searchPlaces: vi.fn() }));

const search = vi.mocked(catalog.searchPlaces);
const found = (total: number) => ({ items: [{ id: '1' } as catalog.Place], total, page: 1, limit: 12 });

describe('zonePlaces', () => {
  beforeEach(() => {
    search.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('stays within a kilometer where there are places, and drops the kinds with fewer than two', async () => {
    search.mockImplementation(async ({ kinds }) => found(!kinds ? 329 : kinds[0] === 'bar' ? 26 : 1));
    const places = await zonePlaces({ id: 'montevideo/pocitos' });
    expect(places.radiusKm).toBe(1);
    expect(places.kinds.map(({ kind, total }) => [kind.kind, total])).toEqual([['bar', 26]]);
    expect(search.mock.calls.every(([query]) => query.zone === 'montevideo/pocitos' && query.radiusKm === 1)).toBe(true);
  });

  it('looks further around a barrio with few places', async () => {
    search.mockImplementation(async ({ radiusKm }) => found(radiusKm === 1 ? 2 : 11));
    const places = await zonePlaces({ id: 'montevideo/melilla' });
    expect(places.radiusKm).toBe(2);
    expect(places.best).toMatchObject({ ok: true, value: { total: 11 } });
  });

  it('keeps a failed read as a failure', async () => {
    search.mockRejectedValue(new Error('Catalog API 502'));
    expect(await zonePlaces({ id: 'montevideo/pocitos' })).toMatchObject({ radiusKm: 1, best: { ok: false }, kinds: [] });
  });
});
