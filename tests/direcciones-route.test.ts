import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const searchPlaces = vi.fn();
vi.mock('@/lib/geocode', () => ({ searchPlaces, placeAt: vi.fn() }));
vi.mock('@/lib/location', async (original) => ({
  ...(await original<typeof import('@/lib/location')>()),
  allZones: async () => [
    { slug: 'ciudad-de-la-costa', name: 'Ciudad de la Costa', kind: 'city', city: 'ciudad-de-la-costa', lat: -34.82, lng: -55.95 },
    { slug: 'solymar', name: 'Solymar', kind: 'barrio', city: 'ciudad-de-la-costa', lat: -34.83, lng: -55.94 },
  ],
}));

const { GET } = await import('@/app/api/direcciones/route');
const ask = async (q: string) => {
  const response = await GET(new NextRequest(`https://antojate.uy/api/direcciones?${new URLSearchParams({ direccion: q })}`));
  return { status: response.status, body: await response.json(), cache: response.headers.get('Cache-Control') };
};

describe('GET /api/direcciones for a street nobody knows', () => {
  beforeEach(() => {
    searchPlaces.mockReset();
  });

  it('says where the line is, to open the map there', async () => {
    searchPlaces.mockResolvedValue({ places: [], complete: true });
    const { status, body } = await ask('Calle 22 esquina 19, Solymar');
    expect(status).toBe(200);
    expect(body.items).toEqual([]);
    expect(body.near).toMatchObject({ lat: -34.83, lng: -55.94 });
    expect(body.near.name).toContain('Solymar');
  });

  it('says it too when the address services do not answer, with a 200: Cloudflare replaces the body of a 502', async () => {
    searchPlaces.mockRejectedValue(new Error('down'));
    const { status, body, cache } = await ask('Manzana 15 solar 3 Solymar');
    expect(status).toBe(200);
    expect(body.error).toBeTruthy();
    expect(body.near.name).toContain('Solymar');
    expect(cache).toBe('no-store');
  });

  it('leaves it out when there are places, or the line names no area', async () => {
    searchPlaces.mockResolvedValue({ places: [{ line: 'Calle 22', lat: -34.8, lng: -55.9 }], complete: true });
    expect((await ask('Calle 22, Solymar')).body.near).toBeUndefined();
    searchPlaces.mockResolvedValue({ places: [], complete: false });
    const { body, cache } = await ask('Calle inventada 123');
    expect(body).toEqual({ items: [] });
    expect(cache).toBe('no-store');
  });
});
