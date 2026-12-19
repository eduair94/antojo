import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CatalogError, cities } from '@/lib/catalog';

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
    vi.stubEnv('CATALOG_API_KEY', 'test-key');
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('sends a request again when the connection drops before the answer', async () => {
    fetchMock.mockRejectedValueOnce(socketReset()).mockResolvedValueOnce(ok({ items: [{ slug: 'montevideo' }] }));
    await expect(cities()).resolves.toEqual({ items: [{ slug: 'montevideo' }] });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('sends a request again when the connection drops while the answer is read', async () => {
    const cut = { ok: true, status: 200, headers: new Headers(), json: () => Promise.reject(socketReset('terminated')) } as unknown as Response;
    fetchMock.mockResolvedValueOnce(cut).mockResolvedValueOnce(ok({ items: [] }));
    await expect(cities()).resolves.toEqual({ items: [] });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('gives up after one retry so a dead catalog fails fast', async () => {
    fetchMock.mockRejectedValue(socketReset());
    await expect(cities()).rejects.toThrow('fetch failed');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not retry an answer the API gave on purpose', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: 'not found' }), { status: 404 }));
    await expect(cities()).rejects.toBeInstanceOf(CatalogError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
