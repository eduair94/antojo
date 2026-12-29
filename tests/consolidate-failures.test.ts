import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest';
import { productKey } from '@/lib/text';
import { canonicalDish, type Aliases } from '../scripts/taxonomy/refine';
import { runScript } from './fixtures/run-script';

/** Stands in for Claude (always out of credit) and Gemini; a verdict of null is a request that fails. */
let server: Server;
let base: string;
let cwd: string;
let verdict: (question: string) => object | null;
let asked: ('first pass' | 'verification')[];

beforeAll(async () => {
  server = createServer((request, response) => {
    let raw = '';
    request.on('data', (chunk) => (raw += chunk));
    request.on('end', () => {
      response.setHeader('content-type', 'application/json');
      if (request.method === 'GET') return response.end(JSON.stringify({ data: [], has_more: false }));
      if (!request.url!.includes(':generateContent')) {
        return response.writeHead(400).end(JSON.stringify({ type: 'error', error: { type: 'x', message: 'Your credit balance is too low' } }));
      }
      const body = JSON.parse(raw);
      const verifying = body.systemInstruction.parts[0].text.startsWith('Revisás fusiones');
      asked.push(verifying ? 'verification' : 'first pass');
      const answer = verifying ? verdict(body.contents[0].parts[0].text) : { groups: [] };
      if (!answer) return response.writeHead(400).end('{"error":{"message":"no"}}');
      response.end(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] }, finishReason: 'STOP' }],
          usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 100 },
        }),
      );
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.close());

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'consolidate-'));
  mkdirSync(join(cwd, 'data/taxonomy'), { recursive: true });
  mkdirSync(join(cwd, '.cache/taxonomy'), { recursive: true });
  asked = [];
  verdict = () => null;
});
afterEach(() => rmSync(cwd, { recursive: true, force: true }));

const ALIASES = 'data/taxonomy/aliases.json';
const published = () => JSON.parse(readFileSync(join(cwd, ALIASES), 'utf8')) as Aliases;

/** The site as it is: these merges published, and a catalog that sells the dishes that survived them. */
function publish(aliases: Aliases) {
  const dishes = [...new Set(Object.values(aliases)), 'Fainá'];
  const write = (file: string, data: unknown) => writeFileSync(join(cwd, file), JSON.stringify(data));
  write(ALIASES, aliases);
  write('data/taxonomy/names.json', Object.fromEntries(dishes.map((dish) => [productKey(dish), { dish, category: 'empanadas', cuisine: 'uruguaya', rarity: 0 }])));
  write(
    '.cache/taxonomy/products.json',
    dishes.map((name, id) => ({ id: String(id), vendorId: 'v', city: null, name, description: null, section: null, price: 1, image: null })),
  );
}

const consolidate = (env: Record<string, string> = {}) =>
  runScript('scripts/taxonomy/consolidate.ts', cwd, {
    CLAUDE_CLI_API_KEY: '',
    CLAUDE_CREDIT_KEYS: 'account=not-a-key',
    ANTHROPIC_BASE_URL: base,
    GEMINI_API_KEY: 'not-a-key',
    GEMINI_BASE_URL: base,
    GEMINI_MONTHLY_CAP_USD: '',
    GEMINI_RUN_CAP_USD: '',
    ...env,
  }).ended;

const MERGES: Aliases = { Lahmacun: 'Lahmajun', 'Milanesa en pan': 'Milanesa al pan' };

it('the published merges stay when the cap is reached between the first pass and the verification', async () => {
  publish(MERGES);
  // The first pass costs USD 0.00055.
  const { code, output } = await consolidate({ GEMINI_RUN_CAP_USD: '0.0005' });
  expect(asked).toEqual(['first pass']);
  expect(output).toContain('per run reached');
  expect(code).toBe(0);
  expect(published()).toEqual(MERGES);
}, 60_000);

it('the published merges stay when nobody can answer', async () => {
  publish(MERGES);
  const { output } = await consolidate({ GEMINI_API_KEY: '' });
  expect(asked).toEqual([]);
  expect(output).toContain('No Claude key in the pool can answer');
  // A public log: which account ran dry is nobody's business.
  expect(output).toContain('credit key 1 unusable');
  expect(output).not.toContain('account');
  expect(published()).toEqual(MERGES);
}, 60_000);

it('a verification that answers can still undo a merge', async () => {
  publish(MERGES);
  verdict = () => ({ groups: [{ g: 0, parts: [{ names: [0, 1], best: 0 }] }] });
  await consolidate();
  expect(Object.keys(published())).toHaveLength(1);
}, 60_000);

it('merges kept from a failed request and merges accepted in the same run make no chains or cycles', async () => {
  // 250 names fill one verification request, so the other group goes in a second one.
  const big: Aliases = Object.fromEntries(Array.from({ length: 249 }, (_, n) => [`Empanada número ${n + 1}`, 'Empanada número 0']));
  publish({ ...big, Lahmacun: 'Lahmajun' });
  // Only the small group is answered, and its verdict turns the merge around.
  verdict = (question) => {
    if (!question.includes('Lahmacun')) return null;
    const best = Number(/(\d+)\. Lahmacun/.exec(question)![1]);
    return { groups: [{ g: 0, parts: [{ names: [0, 1], best }] }] };
  };
  const { output } = await consolidate();
  expect(output).toContain('1 requests failed');
  const aliases = published();
  expect(aliases).toEqual({ ...big, Lahmajun: 'Lahmacun' });
  for (const [from, to] of Object.entries(aliases)) expect(canonicalDish(aliases, from)).toBe(to);
}, 60_000);
