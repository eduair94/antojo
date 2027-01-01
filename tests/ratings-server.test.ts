import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { lineId } from '@/lib/favorites';
import { handleAsk, handleVote, ratingLimits, RatingStore, VOTES_PER_LINE, type RatingDeps } from '@/lib/ratings-server';

const LINE = lineId('app:12', '345');
const voter = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const DAY = 86_400_000;

let dir: string;
let store: RatingStore;
let now: number;
let deps: RatingDeps;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'antojo-ratings-'));
  store = RatingStore.open(dir);
  now = Date.parse('2027-01-01T15:00:00Z');
  deps = { store, now: () => now, limits: ratingLimits() };
});

afterEach(() => {
  store.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
});

const request = (method: 'PUT' | 'POST', body: unknown, { ip = '200.40.1.1', origin = 'https://antojate.uy' } = {}) =>
  new Request('https://antojate.uy/api/calificaciones', { method, body: JSON.stringify(body), headers: { origin, host: 'antojate.uy', 'cf-connecting-ip': ip } });
const vote = (n: number, rating: number | null, ip?: string) => handleVote(request('PUT', { line: LINE, voter: voter(n), rating }, { ip }), deps);
const ask = async () => (await (await handleAsk(request('POST', { lines: [LINE] }), deps)).json()) as { results: Record<string, unknown> };

describe('a full store', () => {
  it('takes nobody new, and still lets a vote change', async () => {
    store.close();
    store = RatingStore.open(dir, 1);
    deps = { ...deps, store };
    expect((await vote(1, 3)).status).toBe(200);
    expect((await vote(2, 3)).status).toBe(503);
    expect((await vote(1, 1)).status).toBe(200);
    expect(store.counts(LINE)).toEqual({ bad: 1, good: 0, great: 0 });
  });
});

describe('voting', () => {
  it('keeps the last face of a browser, and shows the result from five votes', async () => {
    await vote(1, 1, '200.40.1.1');
    await vote(1, 3, '200.40.1.1');
    expect(store.counts(LINE)).toEqual({ bad: 0, good: 0, great: 1 });
    for (let n = 2; n <= 4; n++) await vote(n, 2, `200.40.1.${n}`);
    expect((await ask()).results).toEqual({});
    const last = (await (await vote(5, 1, '200.40.1.5')).json()) as { result: unknown };
    expect(last.result).toEqual({ liked: 4, total: 5 });
    expect((await ask()).results).toEqual({ [LINE]: { liked: 4, total: 5 } });
  });

  it('takes a vote back and lets it return, without counting it as somebody new', async () => {
    for (let n = 0; n < VOTES_PER_LINE + 3; n++) {
      expect((await vote(1, 3)).status).toBe(200);
      expect((await vote(1, null)).status).toBe(200);
    }
    expect(store.counts(LINE)).toEqual({ bad: 0, good: 0, great: 0 });
  });

  it('writes nothing for a vote taken back that it never had', async () => {
    expect((await vote(9, null)).status).toBe(200);
    expect(store.counts(LINE)).toEqual({ bad: 0, good: 0, great: 0 });
  });

  it('stops new votes of one connection on a line, lets others go on and opens again the next day', async () => {
    for (let n = 1; n <= VOTES_PER_LINE; n++) expect((await vote(n, 3)).status).toBe(200);
    expect((await vote(50, 1)).status).toBe(429);
    expect((await vote(1, 2)).status).toBe(200);
    expect((await vote(51, 1, '186.50.0.9')).status).toBe(200);
    now += DAY + 1;
    expect((await vote(50, 1)).status).toBe(200);
  });

  it('counts a whole IPv6 network as one connection', async () => {
    for (let n = 1; n <= VOTES_PER_LINE; n++) await vote(n, 3, `2800:a4::${n}`);
    expect((await vote(50, 3, '2800:a4::99')).status).toBe(429);
  });

  it('refuses another site, nonsense and a server without a store', async () => {
    expect((await handleVote(request('PUT', { line: LINE, voter: voter(1), rating: 3 }, { origin: 'https://otro.example' }), deps)).status).toBe(403);
    expect((await handleVote(request('PUT', { line: 'x', voter: voter(1), rating: 3 }), deps)).status).toBe(400);
    expect((await handleVote(request('PUT', { line: LINE, voter: voter(1), rating: 3 }), { ...deps, store: null })).status).toBe(503);
    expect((await handleAsk(request('POST', { lines: [] }), deps)).status).toBe(400);
  });

  it('never keeps the number a browser gave itself', async () => {
    await vote(1, 3);
    expect(store.knows(LINE, voter(1))).toBe(false);
  });
});

describe('the two releases of a deploy', () => {
  it('see each other’s votes in the same file', () => {
    const other = RatingStore.open(dir);
    try {
      store.vote(LINE, 'a', 3, now);
      other.vote(LINE, 'b', 1, now);
      expect(store.counts(LINE)).toEqual({ bad: 1, good: 0, great: 1 });
      expect(other.counts(LINE)).toEqual({ bad: 1, good: 0, great: 1 });
    } finally {
      other.close();
    }
  });
});
