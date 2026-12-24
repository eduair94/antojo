import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CatalogError, cities, dropWait, priceStats, searchProducts } from '@/lib/catalog';

/** What Node's fetch throws when a pooled connection was closed by the far side. */
function socketReset(message = 'fetch failed'): TypeError {
  return new TypeError(message, { cause: Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' }) });
}

function ok(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

describe('catalog client', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubEnv('CATALOG_API_KEY', 'test-key');
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  /** Runs a catalog call to its end, letting the retry waits pass at once. */
  async function settled<T>(call: Promise<T>): Promise<T> {
    const outcome = call.then(
      (value) => ({ value }),
      (error: unknown) => ({ error }),
    );
    await vi.runAllTimersAsync();
    const result = await outcome;
    if ('error' in result) throw result.error;
    return result.value;
  }

  it('sends a request again when the connection drops before the answer', async () => {
    fetchMock.mockRejectedValueOnce(socketReset()).mockResolvedValueOnce(ok({ items: [{ slug: 'montevideo' }] }));
    await expect(settled(cities())).resolves.toEqual({ items: [{ slug: 'montevideo' }] });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('tries a third time when the retry lands on a dropped connection too', async () => {
    fetchMock
      .mockRejectedValueOnce(socketReset())
      .mockRejectedValueOnce(socketReset('terminated'))
      .mockResolvedValueOnce(ok({ items: [] }));
    await expect(settled(cities())).resolves.toEqual({ items: [] });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('waits longer before each new try', () => {
    expect(dropWait(0)).toBeGreaterThanOrEqual(0.5);
    expect(dropWait(1)).toBeGreaterThan(dropWait(0));
  });

  /** Sends 40 requests at once and returns the most that were open together. */
  async function mostInFlight(request: () => Promise<unknown>): Promise<number> {
    let inFlight = 0;
    let peak = 0;
    fetchMock.mockImplementation(async () => {
      inFlight++;
      peak = Math.max(peak, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 10));
      inFlight--;
      return ok({ items: [] });
    });
    const calls = Promise.all(Array.from({ length: 40 }, request));
    await vi.runAllTimersAsync();
    await expect(calls).resolves.toHaveLength(40);
    expect(fetchMock).toHaveBeenCalledTimes(40);
    return peak;
  }

  it('keeps at most 16 requests in flight and sends the rest as slots free', async () => {
    expect(await mostInFlight(cities)).toBe(16);
  });

  it('keeps a whole build to one open request per thread of the catalog machine', async () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build');
    vi.resetModules();
    const building = await import('@/lib/catalog');
    const { default: nextConfig } = await import('../next.config');
    const perWorker = await mostInFlight(building.cities);
    expect(perWorker * nextConfig.experimental!.cpus!).toBe(4);
  });

  it('sends a request again when the connection drops while the answer is read', async () => {
    const cut = { ok: true, status: 200, headers: new Headers(), json: () => Promise.reject(socketReset('terminated')) } as unknown as Response;
    fetchMock.mockResolvedValueOnce(cut).mockResolvedValueOnce(ok({ items: [] }));
    await expect(settled(cities())).resolves.toEqual({ items: [] });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('gives up after two retries so a dead catalog still fails', async () => {
    fetchMock.mockRejectedValue(socketReset());
    await expect(settled(cities())).rejects.toThrow('fetch failed');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('gives every request a deadline and does not resend one that ran out of time', async () => {
    fetchMock.mockRejectedValue(new DOMException('The operation timed out.', 'TimeoutError'));
    await expect(settled(cities())).rejects.toThrow('timed out');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('does not retry an answer the API gave on purpose', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: 'not found' }), { status: 404 }));
    await expect(settled(cities())).rejects.toBeInstanceOf(CatalogError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reads a city without delivery-app branches as no results, not as a failure', async () => {
    const unknown = () => new Response(JSON.stringify({ error: 'Unknown city: artigas. GET /v1/cities lists the cities with branches.' }), { status: 404 });
    fetchMock.mockImplementation(async () => unknown());
    await expect(settled(searchProducts({ q: 'pizza', city: 'artigas' }))).resolves.toMatchObject({ items: [], total: 0 });
    await expect(settled(priceStats({ q: 'pizza', city: 'artigas' }))).resolves.toMatchObject({ overall: { products: 0, median: null }, groups: [] });
  });

  it('sends catalog requests over an HTTP/1.1 agent instead of the default HTTP/2 one', async () => {
    fetchMock.mockResolvedValueOnce(ok({ items: [] }));
    await settled(cities());
    const init = fetchMock.mock.calls[0]?.[1] as { dispatcher?: { dispatch?: unknown } } | undefined;
    expect(typeof init?.dispatcher?.dispatch).toBe('function');
    expect(init?.dispatcher).not.toBe((globalThis as Record<symbol, unknown>)[Symbol.for('undici.globalDispatcher.2')]);
  });
});
