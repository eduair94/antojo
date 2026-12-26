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

  const row = (localidad: string, lat: number, lng: number) => ({ type: 'CALLEyPORTAL', nomVia: '8 DE OCTUBRE', portalNumber: 2700, localidad, departamento: localidad, lat, lng });
  /** The State's service with one answer for Montevideo and one for the whole country; null is down. */
  function stateAnswers(capital: unknown[] | null, country: unknown[] | null) {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const answer = !url.includes('ide.uy') ? [] : new URL(url).searchParams.get('q')!.includes('Montevideo') ? capital : country;
        return answer ? new Response(JSON.stringify(answer)) : new Response('', { status: 503 });
      }),
    );
  }

  it('leaves out the same street of another town when its numbers do not get to the door', async () => {
    stateAnswers([row('MONTEVIDEO', -34.8895, -56.1604)], [{ ...row('SALTO', -31.387, -57.933), portalNumber: 3145 }]);
    await expect(searchPlaces('8 de octubre 2700')).resolves.toMatchObject({ places: [{ area: 'Montevideo' }], complete: true });
  });

  it('keeps the answer for Montevideo when the search of the country fails', async () => {
    stateAnswers([row('MONTEVIDEO', -34.8895, -56.1604)], null);
    await expect(searchPlaces('8 de octubre 2700')).resolves.toMatchObject({ places: [{ area: 'Montevideo' }], complete: false });
  });

  it('does not offer the same street of another town when Montevideo did not answer', async () => {
    stateAnswers(null, [row('SALTO', -31.387, -57.933)]);
    await expect(searchPlaces('8 de octubre 2700')).rejects.toThrow();
  });

  it('does not answer a corner that does not exist with a street of another town', async () => {
    services({ ide: [], map: [{ ...POCITOS, name: 'General Rivera', address: { road: 'General Fructuoso Rivera', city: 'Salto' } }] });
    await expect(searchPlaces('25 de mayo y rincon')).resolves.toEqual({ places: [], complete: true });
  });

  it('gives what the other one found, marked as partial', async () => {
    services({ ide: null, map: [POCITOS] });
    const { places, complete } = await searchPlaces('Pocitos');
    expect(places).toHaveLength(1);
    expect(complete).toBe(false);
  });
});
