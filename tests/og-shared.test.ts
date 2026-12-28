import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sharedAddress } from '@/lib/own-tops';
import type { SharedTop } from '@/lib/own-tops';

/** The picture of a shared top: what is drawn is its title, and no longer than it may be shown. */
vi.mock('@/lib/og/draw', () => ({ drawCard: vi.fn(async ({ title }: { title: string }) => Buffer.from(title)) }));
const readSharedTop = vi.fn<(address: string, ip: string) => Promise<SharedTop | null>>();
vi.mock('@/lib/shared-tops', () => ({ readSharedTop: (address: string, ip: string) => readSharedTop(address, ip) }));

const address = sharedAddress('0'.repeat(20), 'abcdefghij');
const top = { address, title: 'Mis pizzas', author: null, entries: [{ name: 'Uno' }], updatedAt: 7 } as unknown as SharedTop;

describe('/og of a shared top', () => {
  let get: () => Promise<Response>;
  beforeEach(async () => {
    vi.resetModules();
    vi.useFakeTimers();
    readSharedTop.mockReset().mockResolvedValue(top);
    const { GET } = await import('@/app/og/[...path]/route');
    const path = ['tops', 'compartido', address, '7.jpg'];
    get = () => GET(new Request(`https://antojate.uy/og/${path.join('/')}`), { params: Promise.resolve({ path }) });
  });
  afterEach(() => void vi.useRealTimers());

  it('tells caches only the time it has left', async () => {
    expect((await get()).headers.get('cache-control')).toBe('public, max-age=300, s-maxage=300, stale-while-revalidate=0');
    vi.advanceTimersByTime(200_000);
    expect((await get()).headers.get('cache-control')).toBe('public, max-age=100, s-maxage=100, stale-while-revalidate=0');
    expect(readSharedTop).toHaveBeenCalledTimes(1);
  });

  it('is gone in five minutes once the top is, and is never kept because it could not be read', async () => {
    expect(await (await get()).text()).toBe('Mis pizzas');
    vi.advanceTimersByTime(300_000);
    readSharedTop.mockRejectedValue(new Error('too many reads'));
    expect(await (await get()).text()).not.toContain('Mis pizzas');
    readSharedTop.mockResolvedValue(null);
    expect((await get()).status).toBe(404);
  });
});
