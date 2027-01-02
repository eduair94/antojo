import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CardDiscounts, DiscountsAnswer } from '@/lib/card-discounts';

const HOUR = 3_600_000;
const store = { recall: vi.fn(), keep: vi.fn(async () => {}) };
vi.mock('@/lib/answer-store', () => ({ sharedAnswerStore: () => store }));

const answer = (size: number): DiscountsAnswer => ({
  generatedAt: '2027-01-01T10:00:00Z',
  items: Array.from({ length: size }, (_, index) => ({
    locationId: `freddo-${index}`,
    brandId: 'freddo',
    brandName: 'Freddo',
    categories: ['Heladerías'],
    lat: -34.9 + index / 100,
    lng: -56.1,
    banks: [{ bankId: 'oca', bankName: 'OCA', creditDescription: '20%', debitDescription: null, availableDays: null }],
  })),
});
const stored = (size: number): CardDiscounts => ({
  readAt: null,
  brands: {},
  places: answer(size).items.map(({ lat, lng }) => ({ name: 'Freddo', lat, lng, page: null, banks: [] })),
});
const answers = (size: number) => vi.fn(async () => Response.json(answer(size)));
/** A process that just started. */
const started = async () => {
  vi.resetModules();
  return (await import('@/lib/card-discounts-data')).cardDiscounts;
};

beforeEach(() => {
  vi.stubEnv('CARD_DISCOUNTS_URL', 'https://discounts.test/api');
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'info').mockImplementation(() => {});
  store.recall.mockReset().mockResolvedValue(null);
  store.keep.mockClear();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('cardDiscounts', () => {
  it('asks nobody without an address', async () => {
    vi.stubEnv('CARD_DISCOUNTS_URL', '');
    const fetch = answers(600);
    vi.stubGlobal('fetch', fetch);
    expect((await (await started())()).size).toBe(0);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('reads once for everybody and keeps it on disk', async () => {
    const fetch = answers(600);
    vi.stubGlobal('fetch', fetch);
    const cardDiscounts = await started();
    expect((await Promise.all([cardDiscounts(), cardDiscounts()])).map(({ size }) => size)).toEqual([600, 600]);
    await cardDiscounts();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(store.keep).toHaveBeenCalledTimes(1);
  });

  it('serves an old copy from disk at once while the source hangs', async () => {
    store.recall.mockResolvedValue({ body: stored(600), ageMs: 4 * HOUR });
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    );
    const from = Date.now();
    expect((await (await started())()).size).toBe(600);
    expect(Date.now() - from).toBeLessThan(1000);
  });

  it('keeps the answer before when the new one lacks a source', async () => {
    store.recall.mockResolvedValue({ body: stored(1000), ageMs: 4 * HOUR });
    vi.stubGlobal('fetch', answers(720));
    const cardDiscounts = await started();
    await cardDiscounts();
    await vi.waitFor(() => expect(console.warn).toHaveBeenCalledWith('[card-discounts]', 'only 720 places'));
    expect((await cardDiscounts()).size).toBe(1000);
    expect(store.keep).not.toHaveBeenCalled();
  });

  it('never throws: a broken copy on disk or a failed read is no discounts', async () => {
    store.recall.mockResolvedValue({ body: {}, ageMs: 0 });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 503 })),
    );
    expect((await (await started())()).size).toBe(0);
  });
});
