import { mkdtemp, readdir, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_AGE_MS, answerStore, storable } from '@/lib/answer-store';

const HOUR = 3_600_000;
const REQUEST = 'https://catalog.test/v1/products?q=chivito';

describe('answer store', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'antojo-answers-'));
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  const files = async () => (await readdir(dir, { recursive: true })).filter((name) => name.endsWith('.gz'));
  /** Makes every stored file look `ms` older. */
  const age = async (ms: number) => {
    const at = new Date(Date.now() - ms);
    for (const name of await files()) await utimes(join(dir, name), at, at);
  };

  it('gives back what it stored, for that request only', async () => {
    const store = answerStore(dir);
    await store.keep(REQUEST, { items: [{ name: 'Chivito canadiense', price: 850 }] });
    expect((await store.recall(REQUEST))?.body).toEqual({ items: [{ name: 'Chivito canadiense', price: 850 }] });
    expect(await store.recall(`${REQUEST}&page=2`)).toBeNull();
    expect((await answerStore(dir).recall(REQUEST))?.body).toBeTruthy(); // another process, after a deploy
  });

  it('writes again only after some hours', async () => {
    const store = answerStore(dir);
    await store.keep(REQUEST, 'old');
    await store.keep(REQUEST, 'new');
    expect((await store.recall(REQUEST))?.body).toBe('old');
    await age(7 * HOUR);
    await store.keep(REQUEST, 'new');
    expect((await store.recall(REQUEST))?.body).toBe('new');
  });

  it('does not show an answer that is too old, nor a broken file', async () => {
    const store = answerStore(dir);
    await store.keep(REQUEST, 'old');
    await age(MAX_AGE_MS + HOUR);
    expect(await store.recall(REQUEST)).toBeNull();
    await writeFile(join(dir, (await files())[0]), 'not gzip');
    expect(await store.recall(REQUEST)).toBeNull();
  });

  it('prunes old answers and stays under its size, newest kept', async () => {
    const store = answerStore(dir, { maxBytes: 1 });
    await store.keep(REQUEST, 'over the limit by itself');
    await store.prune();
    expect(await files()).toHaveLength(0);

    const roomy = answerStore(dir);
    await roomy.keep('expired', 1);
    await age(MAX_AGE_MS + HOUR);
    await roomy.keep('fresh', 2);
    await roomy.prune();
    expect(await files()).toHaveLength(1);
    expect((await roomy.recall('fresh'))?.body).toBe(2);
  });

  it('never fails a page when the disk does', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const file = join(dir, 'a-file');
    await writeFile(file, '');
    const store = answerStore(file);
    await expect(store.keep(REQUEST, 1)).resolves.toBeUndefined();
    await expect(store.recall(REQUEST)).resolves.toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it("never stores a visitor's coordinates", () => {
    expect(storable(new URL(REQUEST))).toBe(true);
    expect(storable(new URL(`${REQUEST}&lat=-34.9&lng=-56.1`))).toBe(false);
  });
});

describe('catalog reads with a store', () => {
  let dir: string;
  const fetchMock = vi.fn();
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'antojo-answers-'));
    vi.resetModules();
    vi.stubEnv('CATALOG_API_KEY', 'test-key');
    vi.stubEnv('CATALOG_STORE_DIR', dir);
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    await rm(dir, { recursive: true, force: true });
  });

  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
  /** Waits for the answer on disk and makes it 7 hours old: one under 6 hours is shown with no request at all. */
  const stored = async () => {
    const files = async () => (await readdir(dir, { recursive: true })).filter((name) => name.endsWith('.gz'));
    await vi.waitFor(async () => expect(await files()).toHaveLength(1));
    const at = new Date(Date.now() - 7 * HOUR);
    await utimes(join(dir, (await files())[0]), at, at);
  };

  it('shows the last good answer when the catalog times out or is down', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { vendor } = await import('@/lib/catalog');
    fetchMock.mockResolvedValueOnce(json({ id: '7', name: 'Bar Uno' }));
    await vendor('7');
    await stored();
    fetchMock.mockRejectedValueOnce(new DOMException('The operation was aborted due to timeout', 'TimeoutError'));
    await expect(vendor('7')).resolves.toEqual({ id: '7', name: 'Bar Uno' });
    fetchMock.mockResolvedValueOnce(json({ error: 'origin down' }, 530));
    await expect(vendor('7')).resolves.toEqual({ id: '7', name: 'Bar Uno' });
    expect(warn.mock.calls.flat().join()).toContain('last good answer');
  });

  it('believes the catalog when it says a place is gone', async () => {
    const { vendor } = await import('@/lib/catalog');
    fetchMock.mockResolvedValueOnce(json({ id: '7', name: 'Bar Uno' }));
    await vendor('7');
    await stored();
    fetchMock.mockResolvedValueOnce(json({ error: 'not found' }, 404));
    await expect(vendor('7')).rejects.toThrow('404');
  });

  it('still fails with nothing stored', async () => {
    const { vendor } = await import('@/lib/catalog');
    fetchMock.mockRejectedValueOnce(new DOMException('The operation was aborted due to timeout', 'TimeoutError'));
    await expect(vendor('8')).rejects.toThrow('timeout');
  });
});
