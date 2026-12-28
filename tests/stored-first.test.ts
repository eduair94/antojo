import { mkdtemp, readdir, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const HOUR = 3_600_000;

function ok(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

const branch = (name: string) => ({ id: '1', name });
/** A catalog that takes the request and never answers. */
const hangs = () => new Promise<Response>(() => {});

/** What a visitor waits for when the catalog's last answer is on disk (lib/catalog.ts `get`). */
describe('a catalog read with an answer on disk', () => {
  const fetchMock = vi.fn();
  let dir: string;
  let catalog: typeof import('@/lib/catalog');

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'antojo-stored-first-'));
    vi.stubEnv('CATALOG_API_KEY', 'test-key');
    vi.stubEnv('CATALOG_API_URL', 'https://catalog.test');
    vi.stubEnv('CATALOG_STORE_DIR', dir);
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    fetchMock.mockReset();
    vi.resetModules();
    catalog = await import('@/lib/catalog');
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    // An answer may still be on its way to the disk: the folder is emptied again until it goes.
    await rm(dir, { recursive: true, force: true, maxRetries: 3 });
  });

  const files = async () => (await readdir(dir, { recursive: true })).filter((name) => name.endsWith('.gz'));

  /** Reads once so the answer is on disk, then makes it look `hours` old. */
  async function store(read: () => Promise<unknown>, body: unknown, hours: number): Promise<void> {
    fetchMock.mockResolvedValueOnce(ok(body));
    await read();
    await vi.waitFor(async () => expect(await files()).toHaveLength(1));
    const at = new Date(Date.now() - hours * HOUR);
    for (const name of await files()) await utimes(join(dir, name), at, at);
    fetchMock.mockClear();
  }

  it('asks nothing when the answer is a few hours old', async () => {
    await store(() => catalog.vendor('1'), branch('Bar Uno'), 5);
    await expect(catalog.vendor('1')).resolves.toEqual(branch('Bar Uno'));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([1, 19])('asks the catalog for the job of the notices, whatever is on disk (%i h old)', async (hours) => {
    await store(() => catalog.vendor('1'), branch('Bar Uno'), hours);
    fetchMock.mockImplementationOnce(() => new Promise((resolve) => setTimeout(() => resolve(ok(branch('Bar Dos'))), 100)));
    await expect(catalog.catalogNow(() => catalog.vendor('1'))).resolves.toEqual(branch('Bar Dos'));
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ cache: 'no-store' });
    // The page a notice links to says the same.
    const [name] = await files();
    await vi.waitFor(async () => expect(Date.now() - (await stat(join(dir, name))).mtimeMs).toBeLessThan(HOUR / 2));
    await expect(catalog.vendor('1')).resolves.toEqual(branch('Bar Dos'));
    // What the job reads for every page too is read as a page does.
    await expect(catalog.catalogNow(() => catalog.catalogAsPage(() => catalog.vendor('1')))).resolves.toEqual(branch('Bar Dos'));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    // A failure is a failure there, not yesterday's answer.
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 500 }));
    await expect(catalog.catalogNow(() => catalog.vendor('1'))).rejects.toThrow('500');
  });

  it.each([5, 48])('asks the catalog when the stored file cannot be read (%i h old)', async (hours) => {
    await store(() => catalog.vendor('1'), branch('Bar Uno'), hours);
    const [name] = await files();
    const at = new Date(Date.now() - hours * HOUR);
    await writeFile(join(dir, name), 'not gzip');
    await utimes(join(dir, name), at, at);
    let answer!: (response: Response) => void;
    fetchMock.mockImplementationOnce(() => new Promise<Response>((resolve) => (answer = resolve)));
    const read = catalog.vendor('1');
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    answer(ok(branch('Bar Dos')));
    await expect(read).resolves.toEqual(branch('Bar Dos'));
    await new Promise((resolve) => setTimeout(resolve, 100)); // the write behind it, before the folder goes
  });

  it('does not wait for the catalog when the answer is from today', async () => {
    await store(() => catalog.vendor('1'), branch('Bar Uno'), 7);
    fetchMock.mockImplementation(hangs);
    const start = performance.now();
    await expect(catalog.vendor('1')).resolves.toEqual(branch('Bar Uno'));
    expect(performance.now() - start).toBeLessThan(1_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('stores the answer that came after the page, for the next one', async () => {
    await store(() => catalog.vendor('1'), branch('Bar Uno'), 7);
    let answer!: (response: Response) => void;
    fetchMock.mockImplementationOnce(() => new Promise<Response>((resolve) => (answer = resolve)));
    await expect(catalog.vendor('1')).resolves.toEqual(branch('Bar Uno'));
    answer(ok(branch('Bar Dos')));
    fetchMock.mockImplementation(hangs);
    await vi.waitFor(async () => expect(await catalog.vendor('1')).toEqual(branch('Bar Dos')), { timeout: 3_000 });
  });

  it("takes an answer that is there at once (Next's own cache) over the stored one", async () => {
    await store(() => catalog.vendor('1'), branch('Bar Uno'), 7);
    fetchMock.mockResolvedValue(ok(branch('Bar Dos')));
    await expect(catalog.vendor('1')).resolves.toEqual(branch('Bar Dos'));
  });

  it('waits for a normal request when the stored answer is days old, not for one that hangs', async () => {
    await store(() => catalog.vendor('1'), branch('Bar Uno'), 48);
    fetchMock.mockImplementationOnce(() => new Promise<Response>((resolve) => setTimeout(resolve, 300, ok(branch('Bar Dos')))));
    await expect(catalog.vendor('1')).resolves.toEqual(branch('Bar Dos'));

    for (const name of await files()) await utimes(join(dir, name), new Date(Date.now() - 48 * HOUR), new Date(Date.now() - 48 * HOUR));
    fetchMock.mockImplementation(hangs);
    const start = performance.now();
    await expect(catalog.vendor('1')).resolves.toMatchObject({ id: '1' });
    expect(performance.now() - start).toBeLessThan(5_000);
  }, 10_000);

  it('says so when the catalog no longer has it, once the stored answer is not recent', async () => {
    await store(() => catalog.vendor('1'), branch('Bar Uno'), 48);
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: 'Unknown vendor' }), { status: 404 }));
    await expect(catalog.vendor('1')).rejects.toMatchObject({ status: 404 });
  });

  it('leaves the queue to the pages with nothing stored', async () => {
    await store(() => catalog.vendor('1'), branch('Bar Uno'), 7);
    fetchMock.mockImplementation(hangs);
    // 16 requests on their way and one waiting for its turn.
    for (let id = 100; id < 117; id++) void catalog.vendor(String(id));
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(16));
    await expect(catalog.vendor('1')).resolves.toEqual(branch('Bar Uno'));
    expect(fetchMock).toHaveBeenCalledTimes(16);
  });

  it('caps the queue when the stored answers are days old too', async () => {
    await store(() => catalog.vendor('1'), branch('Bar Uno'), 48);
    fetchMock.mockImplementation(hangs);
    for (let id = 100; id < 124; id++) void catalog.vendor(String(id));
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(16));
    const start = performance.now();
    await expect(catalog.vendor('1')).resolves.toEqual(branch('Bar Uno'));
    expect(performance.now() - start).toBeLessThan(1_000);
  });

  it('waits once for a catalog that hangs, not once per read of the page', async () => {
    await store(() => catalog.vendor('1'), branch('Bar Uno'), 48);
    fetchMock.mockImplementation(hangs);
    const start = performance.now();
    for (let read = 0; read < 4; read++) await expect(catalog.vendor('1')).resolves.toEqual(branch('Bar Uno'));
    expect(performance.now() - start).toBeLessThan(4_500);
  }, 15_000);

  it("stores the places around a place, never those around a visitor's point", async () => {
    const point = { lat: -34.9, lng: -56.1 };
    fetchMock.mockImplementation(async () => ok({ items: [], total: 0, page: 1, limit: 9 }));
    await catalog.searchPlaces({ ...point, radiusKm: 1, sort: 'distance', limit: 9 });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(await files()).toHaveLength(0);
    await catalog.placesAround(point, 9);
    await vi.waitFor(async () => expect(await files()).toHaveLength(1));
  });
});
