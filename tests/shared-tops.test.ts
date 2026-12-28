import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sharedAddress } from '@/lib/own-tops';

const text = (stringValue: string) => ({ stringValue });
const document = {
  fields: {
    key: text('abcdefghij'),
    slot: { integerValue: '0' },
    title: text('Mis pizzas'),
    author: text(''),
    intro: text(''),
    entries: { arrayValue: { values: [{ mapValue: { fields: { name: text('Uno') } } }] } },
    updatedAt: { timestampValue: '2026-12-28T10:00:00Z' },
  },
};
const answer = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });
const address = (n: number) => sharedAddress(n.toString(16).padStart(20, '0'), 'abcdefghij');

describe('reading shared tops', () => {
  let read: typeof import('@/lib/shared-tops').readSharedTop;
  const request = vi.fn<typeof fetch>();
  beforeEach(async () => {
    vi.resetModules();
    vi.useFakeTimers();
    request.mockReset().mockImplementation(async () => answer(200, document));
    vi.stubGlobal('fetch', request);
    ({ readSharedTop: read } = await import('@/lib/shared-tops'));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('asks Firestore once a minute, however many people open it', async () => {
    const [first] = await Promise.all([read(address(1), 'a'), read(address(1), 'b'), read(address(1), 'c')]);
    expect(first).toMatchObject({ title: 'Mis pizzas', author: null, entries: [{ name: 'Uno' }] });
    await read(address(1), 'd');
    expect(request).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(61_000);
    await read(address(1), 'd');
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('asks nothing for an address that cannot be one', async () => {
    expect(await read('../../antojo_users/x', 'a')).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });

  it('is gone when unshared or taken down, and stays when Firestore fails', async () => {
    await read(address(1), 'a');
    vi.advanceTimersByTime(61_000);
    request.mockResolvedValueOnce(answer(503));
    expect(await read(address(1), 'a')).toMatchObject({ title: 'Mis pizzas' });
    request.mockResolvedValueOnce(answer(403));
    expect(await read(address(1), 'a')).toBeNull();
    request.mockResolvedValueOnce(answer(404));
    expect(await read(address(2), 'a')).toBeNull();
    request.mockResolvedValueOnce(answer(500));
    await expect(read(address(3), 'a')).rejects.toThrow('500');
  });

  it('has a ceiling per visitor and for all of them', async () => {
    const tried = await Promise.allSettled(Array.from({ length: 10 }, (_, n) => read(address(n), 'one')));
    expect(tried.filter(({ status }) => status === 'fulfilled')).toHaveLength(6);
    await Promise.allSettled(Array.from({ length: 100 }, (_, n) => read(address(100 + n), `visitor-${n}`)));
    // Ten for addresses not seen before; the other ten wait for tops known to be real.
    expect(request).toHaveBeenCalledTimes(10);
  });

  /** Made-up addresses, each from another visitor, during `minutes`; `each` runs once a minute. */
  async function flood(minutes: number, each: (minute: number) => Promise<void>) {
    let n = 1000;
    for (let minute = 1; minute <= minutes; minute++) {
      vi.advanceTimersByTime(60_000);
      await Promise.allSettled(Array.from({ length: 60 }, () => read(address(++n), `visitor-${n}`)));
      await each(minute);
    }
  }

  it('sees a top taken down while somebody floods made-up addresses, and keeps the others up', async () => {
    let down = false;
    request.mockImplementation(async (url) => {
      const id = String(url).split('/').at(-1)!;
      if (id === address(1).split('-')[0]) return down ? answer(403) : answer(200, document);
      return id === address(2).split('-')[0] ? answer(200, document) : answer(404);
    });
    await read(address(1), 'a');
    await read(address(2), 'a');
    await flood(3, async () => {
      expect(await read(address(1), 'b')).not.toBeNull();
    });
    down = true;
    await flood(15, async () => {
      expect(await read(address(1), 'b')).toBeNull();
      expect(await read(address(2), 'c')).toMatchObject({ title: 'Mis pizzas' });
    });
  });

  it('never shows an answer older than five minutes, whatever the reason', async () => {
    await read(address(1), 'a');
    request.mockImplementation(async () => answer(503));
    vi.advanceTimersByTime(4 * 60_000);
    expect(await read(address(1), 'b')).not.toBeNull();
    vi.advanceTimersByTime(61_000);
    await expect(read(address(1), 'c')).rejects.toThrow('503');
  });

  it('stops asking for a visitor who keeps trying addresses with nothing behind', async () => {
    request.mockImplementation(async () => answer(404));
    let n = 0;
    for (let minute = 0; minute < 9; minute++) {
      await Promise.allSettled(Array.from({ length: 6 }, () => read(address(++n), `2800:a4:1:1::${n}`)));
      vi.advanceTimersByTime(60_000);
    }
    expect(request.mock.calls.length).toBeLessThanOrEqual(12);
    request.mockImplementation(async () => answer(200, document));
    expect(await read(address(999), 'somebody else')).not.toBeNull();
  });
});
