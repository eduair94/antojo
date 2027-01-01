import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** Answers after `ms`, unless the request's own deadline comes first. */
const after =
  (ms: number, body: unknown, status = 200) =>
  (init?: RequestInit) =>
    new Promise<Response>((resolve, reject) => {
      setTimeout(() => resolve(json(body, status)), ms);
      init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason as Error), { once: true });
    });
const broken = after(400, { error: { code: 'INTERNAL_ERROR' } }, 500);
const hangs = after(3_600_000, null);
const works = after(360, { id: '1' });
const slow = after(3_000, { id: '1' });
/** Next's fetch gives an answer it keeps in a few ms, as a normal 200. */
const cached = after(5, { id: '1' });

/** What a page waits for while the catalog is down and nothing is stored (2026-12-31: a search took over 40 s). */
describe('a catalog that is down', () => {
  let answer: (init?: RequestInit) => Promise<Response>;
  const fetchMock = vi.fn((url: URL, init?: RequestInit) => (url.pathname.endsWith('/kept') ? cached(init) : answer(init)));
  let catalog: typeof import('@/lib/catalog');

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.stubEnv('CATALOG_API_KEY', 'test-key');
    vi.stubEnv('CATALOG_API_URL', 'https://catalog.test');
    vi.stubEnv('CATALOG_STORE_DIR', '');
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    // The platform's own timer does not follow the fake clock.
    vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
      const controller = new AbortController();
      setTimeout(() => controller.abort(new DOMException('The operation timed out.', 'TimeoutError')), ms);
      return controller.signal;
    });
    fetchMock.mockClear();
    vi.resetModules();
    catalog = await import('@/lib/catalog');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  /** Runs reads one after the other, as a page does, and returns how long each took and whether it brought something. */
  async function read(times: number, id = '1', wrap = <T>(work: () => Promise<T>) => work()): Promise<{ ms: number; ok: boolean }[]> {
    const taken: { ms: number; ok: boolean }[] = [];
    for (let n = 0; n < times; n++) {
      const start = Date.now();
      const ended = wrap(() => catalog.vendor(id)).then(
        () => true,
        () => false,
      );
      let ok: boolean | null = null;
      void ended.then((value) => (ok = value));
      while (ok === null) await vi.advanceTimersByTimeAsync(5);
      taken.push({ ms: Date.now() - start, ok });
    }
    return taken;
  }
  const longest = (reads: { ms: number }[]) => Math.max(...reads.map(({ ms }) => ms));

  /** Five failures, the catalog hanging from then on. */
  async function goDown(): Promise<void> {
    answer = broken;
    await read(5);
    answer = hangs;
  }

  it('makes a page wait a second per read, not the whole deadline', async () => {
    answer = hangs;
    expect((await read(5)).map(({ ms }) => ms)).toEqual([15_000, 15_000, 15_000, 15_000, 15_000]);
    expect(longest(await read(4))).toBeLessThan(1_100);
  });

  it('never makes a page wait for a probe, however long the outage', async () => {
    await goDown();
    for (let minute = 0; minute < 5; minute++) {
      await vi.advanceTimersByTimeAsync(60_000);
      expect(longest(await read(4))).toBeLessThan(1_100);
    }
  });

  it('is noticed while other pages get answers out of the cache, and those neither end it nor use up the probe', async () => {
    answer = broken;
    for (let n = 0; n < 5; n++) {
      await read(1);
      expect(await read(1, 'kept')).toEqual([{ ms: 5, ok: true }]);
    }
    answer = hangs;
    await vi.advanceTimersByTimeAsync(6_000);
    await read(3, 'kept');
    expect(longest(await read(2))).toBeLessThan(1_100);
    // The probe was still due: it is behind the first of those reads, with the whole deadline.
    expect(vi.mocked(AbortSignal.timeout).mock.calls.slice(-2)).toEqual([[15_000], [1_000]]);
  });

  it('is over as soon as a probe is answered, by a slow catalog too', async () => {
    await goDown();
    answer = slow;
    await vi.advanceTimersByTimeAsync(6_000);
    await read(1);
    await vi.advanceTimersByTimeAsync(3_000);
    // Requests cut at one second meanwhile do not put it down again.
    expect(await read(6)).toEqual(Array(6).fill({ ms: 3_000, ok: true }));
  });

  it('ends with any answer of the catalog itself', async () => {
    await goDown();
    answer = works;
    expect(await read(1)).toEqual([{ ms: 360, ok: true }]);
    answer = hangs;
    expect(longest(await read(1))).toBe(15_000);
  });

  it('takes a few failures, or failures an answer came between, for no outage', async () => {
    answer = broken;
    await read(4);
    answer = works;
    await read(1);
    answer = broken;
    await read(4);
    answer = hangs;
    expect(longest(await read(1))).toBe(15_000);
  });

  it('takes failures minutes apart for no outage', async () => {
    answer = broken;
    for (let n = 0; n < 8; n++) {
      await read(1);
      await vi.advanceTimersByTimeAsync(61_000);
    }
    answer = hangs;
    expect(longest(await read(1))).toBe(15_000);
  });

  it.each([404, 429])('does not take a %i for an outage', async (status) => {
    answer = after(360, { error: 'no' }, status);
    await read(8);
    answer = hangs;
    expect(longest(await read(1))).toBe(15_000);
  });

  it('sends nothing twice while it is down', async () => {
    await goDown();
    fetchMock.mockClear();
    answer = after(300, {}, 503);
    await read(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('still gives a job its whole deadline', async () => {
    await goDown();
    const [job] = await read(1, '1', (work) => catalog.catalogNow(work));
    expect(job.ms).toBe(15_000);
  });
});
