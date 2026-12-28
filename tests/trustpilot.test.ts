import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseSiteReviews, TRUSTPILOT } from '@/lib/trustpilot';

const review = (over: Record<string, unknown> = {}) => ({
  id: 'a1',
  rating: 5,
  title: 'Muy útil',
  text: 'Encontré ñoquis  cerca de casa.\n',
  language: 'es',
  isPending: false,
  dates: { publishedDate: '2026-12-20T10:00:00.000Z' },
  consumer: { displayName: 'Ana' },
  ...over,
});
const answer = (reviews: unknown[], unit: Record<string, unknown> = {}) => ({
  data: { pageProps: { businessUnit: { numberOfReviews: reviews.length, trustScore: 4.2, ...unit }, reviews } },
});

describe('parseSiteReviews', () => {
  it('keeps what a card shows, with the spaces tidied', () => {
    expect(parseSiteReviews(answer([review()]))).toEqual({
      score: 4.2,
      total: 1,
      reviews: [{ id: 'a1', rating: 5, author: 'Ana', title: 'Muy útil', text: 'Encontré ñoquis cerca de casa.', publishedAt: '2026-12-20T10:00:00.000Z', language: 'es' }],
    });
  });

  it('does not say the same twice when Trustpilot made the title out of the text', () => {
    const [shown] = parseSiteReviews(answer([review({ title: 'Encontré ñoquis…', text: 'Encontré ñoquis cerca de casa.' })]))!.reviews;
    expect([shown.title, shown.text]).toEqual(['Encontré ñoquis cerca de casa.', '']);
  });

  it('shows low ratings too, newest first', () => {
    const page = parseSiteReviews(answer([review({ id: 'old', dates: { publishedDate: '2026-01-01T00:00:00.000Z' } }), review({ id: 'bad', rating: 1 })]))!;
    expect(page.reviews.map(({ id, rating }) => [id, rating])).toEqual([
      ['bad', 1],
      ['old', 5],
    ]);
  });

  it('leaves out a review it cannot read or that is still pending, not the whole page', () => {
    const page = parseSiteReviews(answer([review(), review({ id: 'b', rating: 9 }), review({ id: 'c', isPending: true }), null]))!;
    expect(page.reviews.map(({ id }) => id)).toEqual(['a1']);
  });

  it('is a page without a score when nobody wrote yet, and null when it is not a page', () => {
    expect(parseSiteReviews(answer([], { trustScore: 0 }))).toEqual({ score: null, total: 0, reviews: [] });
    expect(parseSiteReviews({ error: 'x' })).toBeNull();
    expect(parseSiteReviews(null)).toBeNull();
  });

  it('never says nobody wrote when there are reviews it cannot read, nor counts fewer than it shows', () => {
    expect(parseSiteReviews(answer([review({ rating: '5' })], { numberOfReviews: 12 }))).toEqual({ score: 4.2, total: 12, reviews: [] });
    expect(parseSiteReviews(answer([review()], { numberOfReviews: 0, trustScore: 0 }))!.total).toBe(1);
  });

  it('links to the page of this domain', () => {
    expect(TRUSTPILOT.write).toBe('https://www.trustpilot.com/evaluate/antojate.uy');
  });
});

describe('siteReviews', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });
  const reply = (status: number, body: unknown = {}) => fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));

  it('is null while the domain has no page, or where the reader wants a key', async () => {
    const { siteReviews } = await import('@/lib/site-reviews');
    reply(404);
    expect(await siteReviews()).toBeNull();
    reply(401);
    expect(await siteReviews()).toBeNull();
  });

  it('keeps the last reading when the reader fails, and forgets it when the page is gone', async () => {
    const { siteReviews } = await import('@/lib/site-reviews');
    reply(200, answer([review()]));
    expect((await siteReviews())?.total).toBe(1);
    reply(503);
    expect((await siteReviews())?.total).toBe(1);
    fetchMock.mockRejectedValueOnce(new Error('timeout'));
    expect((await siteReviews())?.total).toBe(1);
    reply(404);
    expect(await siteReviews()).toBeNull();
  });
});
