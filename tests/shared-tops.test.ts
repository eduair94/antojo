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
    expect(request).toHaveBeenCalledTimes(20);
  });
});
