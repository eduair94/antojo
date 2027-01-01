import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Place } from '@/lib/catalog';

const row = {
  id: '857245139879270958',
  name: 'Panadería Doña Dorina',
  kind: 'bakery',
  address: 'Av. Artigas 123',
  city: 'pando',
  phone: '+59822920000',
  lat: -34.7,
  lng: -55.9,
  vendorIds: [],
  closed: null,
} as unknown as Place;
/** The same town, with a menu of its own. */
const priced = { ...row, id: '999001', name: 'Panificadora Con Carta', menuItems: 30 } as Place;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const timedOut = () => Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' });

describe('a place nobody opened before, while the catalog hangs', () => {
  const fetchMock = vi.fn();
  let dir: string;
  let reads: typeof import('@/lib/place-reads');

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'antojo-listing-'));
    vi.stubEnv('CATALOG_STORE_DIR', dir);
    vi.stubEnv('CATALOG_API_KEY', 'test-key');
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.resetModules();
    reads = await import('@/lib/place-reads');

    // What the sitemap leaves on disk: the first page is full of others, the place is on the second.
    const { default: sitemap } = await import('@/app/sitemap');
    const others = Array.from({ length: 100 }, (_, at) => ({ ...row, id: `${at + 1}`, name: `Bar ${at}` }));
    fetchMock.mockImplementation(async (url: URL) => {
      if (url.pathname !== '/v1/places') return json({ items: [], cities: [], total: 0 });
      if (url.searchParams.get('kind') === 'liquor_store') return json({ items: [{ ...row, id: '777', name: 'Vinoteca', kind: 'liquor_store' }], total: 1, page: 1, limit: 100 });
      return json({ items: url.searchParams.get('page') === '1' ? others : [row, priced], total: 102, page: 1, limit: 100 });
    });
    await sitemap().catch(() => {});
    await vi.waitFor(async () => expect((await readdir(dir, { recursive: true })).filter((name) => name.endsWith('.gz')).length).toBeGreaterThanOrEqual(3));
  });

  beforeEach(() => void fetchMock.mockReset());

  afterAll(async () => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    await rm(dir, { recursive: true, force: true, maxRetries: 3 });
  });

  it('shows what the stored listing knows, marked as partial', async () => {
    fetchMock.mockRejectedValue(timedOut());
    const place = await reads.loadPlace('panaderia-dona-dorina-857245139879270958');
    expect(place).toMatchObject({ name: row.name, phone: row.phone, address: row.address, partial: true, openingHours: null, services: [] });
    // The title does not ask the catalog again.
    fetchMock.mockClear();
    expect(await reads.hasNamesake(place!)).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('knows the shops too, which are listed apart', async () => {
    fetchMock.mockRejectedValue(timedOut());
    expect(await reads.loadPlace('vinoteca-777')).toMatchObject({ name: 'Vinoteca', kind: 'liquor_store', partial: true });
  });

  it('knows a place newer than the listing, from the page that links it', async () => {
    const { placesAround } = await import('@/lib/catalog');
    fetchMock.mockImplementation(async () => json({ items: [{ ...row, id: '888', name: 'Tefa Creaciones' }], total: 1, page: 1, limit: 9 }));
    await placesAround({ lat: -34.9, lng: -56.1 }, 9);
    fetchMock.mockReset();
    fetchMock.mockRejectedValue(timedOut());
    expect(await reads.loadPlace('tefa-creaciones-888')).toMatchObject({ name: 'Tefa Creaciones', partial: true });
  });

  it('offers the priced places of its kind from the stored listing, without asking the catalog', async () => {
    const { pricedAlike } = await import('@/lib/listed-places');
    fetchMock.mockRejectedValue(timedOut());
    const alike = await pricedAlike({ id: '5', kind: 'bakery', lat: row.lat, lng: row.lng }, 4);
    expect(alike.map(({ name }) => name)).toEqual(['Panificadora Con Carta']);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('still fails for a place the listing does not have', async () => {
    fetchMock.mockRejectedValue(timedOut());
    await expect(reads.loadPlace('otro-999')).rejects.toThrow('timeout');
  });

  it('believes the catalog when it says the place does not exist', async () => {
    fetchMock.mockImplementation(async () => json({ error: 'not found' }, 404));
    expect(await reads.loadPlace('panaderia-dona-dorina-857245139879270958')).toBeNull();
  });
});
