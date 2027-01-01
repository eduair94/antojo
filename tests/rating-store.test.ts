import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** The browser's half of the faces (components/ratings/rating-store.ts), against a fake server. */

const A = 'linea:app:1:1';
const B = 'linea:app:1:2';
let sent: [line: string, rating: number | null][];
let reply: () => Response;

beforeEach(() => {
  vi.resetModules();
  sent = [];
  reply = () => Response.json({ ok: true, result: null });
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const { line, rating } = JSON.parse(String(init.body)) as { line: string; rating: number | null };
    sent.push([line, rating]);
    return reply();
  });
});

afterEach(() => vi.unstubAllGlobals());

const closedStorage = {
  getItem: () => {
    throw new Error('closed');
  },
  setItem: () => {
    throw new Error('closed');
  },
};

function openStorage() {
  const kept = new Map<string, string>();
  return { kept, getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) };
}

const settled = () => new Promise((resolve) => setTimeout(resolve, 20));

describe('the faces of this browser', () => {
  it('keeps every vote of the visit when the storage is closed', async () => {
    vi.stubGlobal('localStorage', closedStorage);
    const { rate } = await import('@/components/ratings/rating-store');
    rate(A, 3);
    rate(B, 3);
    await settled();
    expect(sent).toEqual([
      [A, 3],
      [B, 3],
    ]);
  });

  it('sends the last of several quick taps', async () => {
    vi.stubGlobal('localStorage', openStorage());
    const { rate } = await import('@/components/ratings/rating-store');
    rate(A, 1);
    rate(A, 2);
    rate(A, 3);
    await settled();
    expect(sent.at(-1)).toEqual([A, 3]);
    expect(sent).toHaveLength(2);
  });

  it('goes back to what the server has when a vote is refused', async () => {
    const storage = openStorage();
    vi.stubGlobal('localStorage', storage);
    const { rate } = await import('@/components/ratings/rating-store');
    rate(A, 3);
    await settled();
    reply = () => Response.json({ ok: false, error: 'No' }, { status: 429 });
    rate(A, 1);
    await settled();
    expect(JSON.parse(storage.kept.get('antojo:calificaciones')!)).toEqual({ [A]: 3 });
  });
});
