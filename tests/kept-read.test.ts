import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keptRead } from '@/lib/kept-read';

const kept = (read: () => Promise<string>) => keptRead({ name: 'x', read, none: null, freshMs: 1000, firstReadMs: 100 });

describe('keptRead', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('reads once for everybody, and serves the old copy while it reads again', async () => {
    const read = vi.fn().mockResolvedValueOnce('a').mockResolvedValueOnce('b');
    const get = kept(read);
    expect(await Promise.all([get(), get()])).toEqual(['a', 'a']);
    expect(read).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1001);
    expect(await get()).toBe('a');
    await vi.advanceTimersByTimeAsync(0);
    expect(await get()).toBe('b');
  });

  it('holds the first page for a moment only, and the read goes on', async () => {
    let finish = (_: string) => {};
    const get = kept(() => new Promise((resolve) => (finish = resolve)));
    const page = get();
    await vi.advanceTimersByTimeAsync(100);
    expect(await page).toBeNull();
    finish('a');
    await vi.advanceTimersByTimeAsync(0);
    expect(await get()).toBe('a');
  });

  it('keeps the copy when a read fails, and tries again for the next page', async () => {
    const read = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce('a').mockRejectedValue(new Error('down'));
    const get = kept(read);
    expect(await get()).toBeNull();
    expect(await get()).toBe('a');
    vi.advanceTimersByTime(1001);
    await get();
    await vi.advanceTimersByTimeAsync(0);
    expect(await get()).toBe('a');
  });
});
