import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { searchPlaces } from '@/lib/geocode';

const POCITOS = {
  lat: '-34.9105',
  lon: '-56.1508',
  name: 'Pocitos',
  display_name: 'Pocitos, Montevideo, Uruguay',
  address: { suburb: 'Pocitos', city: 'Montevideo' },
};

/** Each service answers these rows, or is down with null. */
function services(rows: { ide: unknown[] | null; map: unknown[] | null }) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const answer = String(url).includes('ide.uy') ? rows.ide : rows.map;
      return answer ? new Response(JSON.stringify(answer)) : new Response('', { status: 503 });
    }),
  );
}

describe('searchPlaces when an address service is down', () => {
  beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => undefined));
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('says a street does not exist only when both services answered', async () => {
    services({ ide: [], map: [] });
    await expect(searchPlaces('calle inventada 123')).resolves.toEqual({ places: [], complete: true });
    await expect(searchPlaces('inventada')).resolves.toEqual({ places: [], complete: true });
  });

  it('fails instead of saying "not found" when one of them did not answer', async () => {
    services({ ide: null, map: [] });
    await expect(searchPlaces('calle inventada 123')).rejects.toThrow();
    services({ ide: [], map: null });
    await expect(searchPlaces('inventada')).rejects.toThrow();
  });

  it('gives what the other one found, marked as partial', async () => {
    services({ ide: null, map: [POCITOS] });
    const { places, complete } = await searchPlaces('Pocitos');
    expect(places).toHaveLength(1);
    expect(complete).toBe(false);
  });
});
