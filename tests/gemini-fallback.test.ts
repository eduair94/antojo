import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

/** A stand-in for both APIs (and for the menus' picture server): nothing here reaches a provider. */
interface Reply {
  status: number;
  body: unknown;
}
interface Asked {
  url: string;
  key: string | undefined;
  body: any;
}
let server: Server;
let base: string;
let claude: Reply;
/** What the gateway of the owner's subscription answers; it is asked only when a test sets its key. */
let subscription: Reply;
let gemini: Reply[];
let toClaude: Asked[];
let toGemini: Asked[];
let cwd: string;

const claudeError = (status: number, message: string): Reply => ({ status, body: { type: 'error', error: { type: 'x', message } } });
const claudeSays = (text: string, stop_reason = 'end_turn'): Reply => ({
  status: 200,
  body: {
    id: 'm',
    type: 'message',
    role: 'assistant',
    model: 'claude-haiku-5-5',
    content: text ? [{ type: 'text', text }] : [],
    stop_reason,
    usage: { input_tokens: 1000, output_tokens: 100 },
  },
});
const geminiSays = (text: string, finishReason = 'STOP'): Reply => ({
  status: 200,
  body: {
    candidates: [{ content: { parts: [{ text: 'hmm', thought: true }, { text }] }, finishReason }],
    usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 80, thoughtsTokenCount: 20 },
  },
});
const NO_CREDIT = claudeError(400, 'Your credit balance is too low to access the Anthropic API.');

beforeAll(async () => {
  server = createServer((request, response) => {
    let raw = '';
    request.on('data', (chunk) => (raw += chunk));
    request.on('end', () => {
      if (request.url === '/photo.jpg') return response.setHeader('content-type', 'image/jpeg').end('picture');
      if (request.url === '/gone.jpg') return response.writeHead(404).end();
      if (request.method === 'GET') return response.end(JSON.stringify({ data: [], has_more: false }));
      const isGemini = request.url!.includes(':generateContent');
      const header = isGemini ? request.headers['x-goog-api-key'] : (request.headers['x-api-key'] ?? request.headers.authorization?.replace(/^Bearer\s+/i, ''));
      (isGemini ? toGemini : toClaude).push({ url: request.url!, key: header as string | undefined, body: JSON.parse(raw) });
      const reply = isGemini ? (gemini.length > 1 ? gemini.shift()! : gemini[0]) : header === 'sub' ? subscription : claude;
      // The SDK would insist for seconds on a 429 or a 5xx.
      response.writeHead(reply.status, { 'content-type': 'application/json', 'x-should-retry': 'false' }).end(JSON.stringify(reply.body));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.close());

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'gemini-'));
  vi.spyOn(process, 'cwd').mockReturnValue(cwd);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  toClaude = [];
  toGemini = [];
  claude = NO_CREDIT;
  subscription = claudeError(503, 'down');
  gemini = [geminiSays('{"n":7}')];
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  rmSync(cwd, { recursive: true, force: true });
});

/** askClaude as a new process would load it, with these keys. */
async function load(env: Record<string, string> = {}) {
  const values = {
    CLAUDE_CLI_API_KEY: '',
    CLAUDE_CLI_API_BASE_URL: base,
    CLAUDE_CREDIT_KEYS: 'one=k1,two=k2',
    ANTHROPIC_API_KEY: '',
    ANTHROPIC_BASE_URL: base,
    GEMINI_API_KEY: 'AQ.test',
    GEMINI_BASE_URL: base,
    GEMINI_MONTHLY_CAP_USD: '',
    GEMINI_RUN_CAP_USD: '',
    GITHUB_RUN_ID: 'run-1',
    ...env,
  };
  for (const [name, value] of Object.entries(values)) vi.stubEnv(name, value);
  vi.resetModules();
  return (await import('../scripts/taxonomy/claude')).askClaude;
}

type Ask = Awaited<ReturnType<typeof load>>;
const request = (content: Parameters<Ask>[0]['messages'][0]['content'] = 'question') => ({
  max_tokens: 100,
  system: 'rules',
  output_config: { effort: 'low' as const, format: zodOutputFormat(z.object({ n: z.number() })) },
  messages: [{ role: 'user' as const, content }],
});
const lines = (file: string) =>
  readFileSync(join(cwd, '.cache/taxonomy', file), 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
const spent = () => existsSync(join(cwd, '.cache/taxonomy/ai-spend.jsonl'));
const spend = () => lines('ai-spend.jsonl') as { t: string; k: string; model: string; usd: number; run: string }[];
function spentBefore(rows: { usd: number; t?: string; run?: string }[]) {
  mkdirSync(join(cwd, '.cache/taxonomy'), { recursive: true });
  const now = new Date().toISOString();
  writeFileSync(
    join(cwd, '.cache/taxonomy/ai-spend.jsonl'),
    rows.map((row) => JSON.stringify({ t: now, app: 'antojo', k: 'gemini', model: 'g', run: 'other', ...row })).join('\n') + '\n',
  );
}

describe('askClaude when no Claude key can answer', () => {
  it('Claude answers: Gemini is not asked, and what the credit key spent is written down', async () => {
    claude = claudeSays('{"n":1}');
    const ask = await load();
    expect(await ask(request())).toEqual({ answer: { n: 1 }, input: 1000, output: 100, usd: 0.00015 });
    expect(toGemini).toHaveLength(0);
    expect(spend()).toMatchObject([{ k: 'claude', model: 'claude-haiku-5-5', usd: 0.00015, run: 'run-1' }]);
  });

  it('no credit on any key: Gemini gives the same structured answer, kept with its model and its cost', async () => {
    const ask = await load();
    expect(await ask(request())).toEqual({ answer: { n: 7 }, input: 1000, output: 100, usd: 0.00055, fallback: 'gemini-3.5-flash-lite' });
    expect(toClaude.map(({ key }) => key)).toEqual(['k1', 'k2']);
    expect(toGemini).toMatchObject([
      {
        url: '/v1beta/models/gemini-3.5-flash-lite:generateContent',
        key: 'AQ.test',
        body: {
          systemInstruction: { parts: [{ text: 'rules' }] },
          contents: [{ role: 'user', parts: [{ text: 'question' }] }],
          generationConfig: { thinkingConfig: { thinkingLevel: 'MINIMAL' }, responseMimeType: 'application/json', responseJsonSchema: { type: 'object', required: ['n'] } },
        },
      },
    ]);
    expect(spend()).toMatchObject([{ k: 'gemini', model: 'gemini-3.5-flash-lite', usd: 0.00055, run: 'run-1' }]);
    expect(lines('answers.jsonl')).toMatchObject([{ answer: { n: 7 }, model: 'gemini-3.5-flash-lite' }]);
  });

  it('a kept Gemini answer is not paid again and still says who gave it, also when Claude is back', async () => {
    await (
      await load()
    )(request());
    claude = claudeSays('{"n":1}');
    const again = await load();
    expect(await again(request())).toEqual({ answer: { n: 7 }, input: 0, output: 0, usd: 0, fallback: 'gemini-3.5-flash-lite' });
    expect(toGemini).toHaveLength(1);
  });

  it('the work of Sonnet goes to the bigger model', async () => {
    const ask = await load();
    await ask(request(), 'sonnet');
    expect(toGemini).toMatchObject([{ url: '/v1beta/models/gemini-helium:generateContent', body: { generationConfig: { thinkingConfig: { thinkingLevel: 'LOW' } } } }]);
  });

  it.each([
    ['rejected key', claudeError(401, 'invalid x-api-key')],
    ['limit of the key', claudeError(400, 'You have reached your specified API usage limits.')],
    ['rate limit', claudeError(429, 'rate limited')],
    ['overload', claudeError(529, 'overloaded')],
  ])('%s: Gemini answers', async (_name, reply) => {
    claude = reply;
    const ask = await load();
    expect((await ask(request())).fallback).toBe('gemini-3.5-flash-lite');
  });

  it('an outage does not retire the key: the next request tries Claude again', async () => {
    claude = claudeError(529, 'overloaded');
    const ask = await load({ CLAUDE_CREDIT_KEYS: 'one=k1' });
    await ask(request('first'));
    claude = claudeSays('{"n":1}');
    expect((await ask(request('second'))).fallback).toBeUndefined();
  });

  it('works with Gemini alone', async () => {
    const ask = await load({ CLAUDE_CREDIT_KEYS: '' });
    expect((await ask(request())).answer).toEqual({ n: 7 });
  });

  it.each([
    ['a malformed request', claudeError(400, 'max_tokens: must be positive'), /max_tokens/],
    ['an answer cut off', claudeSays('{"n":'), /parse/],
  ])('%s does not go to Gemini', async (_name, reply, message) => {
    claude = reply;
    const ask = await load();
    await expect(ask(request())).rejects.toThrow(message);
    expect(toGemini).toHaveLength(0);
  });

  it('a refusal does not go to Gemini', async () => {
    claude = claudeSays('', 'refusal');
    const ask = await load();
    expect((await ask(request())).answer).toBeNull();
    expect(toGemini).toHaveLength(0);
  });

  it('without a Gemini key it fails as before', async () => {
    const ask = await load({ GEMINI_API_KEY: '' });
    await expect(ask(request())).rejects.toThrow('No Claude key in the pool can answer');
  });
});

describe("the owner's subscription goes first", () => {
  const withSubscription = { CLAUDE_CLI_API_KEY: 'sub' };

  it('asks the subscription, then every credit key, then Gemini', async () => {
    const ask = await load(withSubscription);
    expect((await ask(request())).fallback).toBe('gemini-3.5-flash-lite');
    expect(toClaude.map(({ key }) => key)).toEqual(['sub', 'k1', 'k2']);
    expect(toGemini).toHaveLength(1);
  });

  it('its answers are kept with their model and are not spend', async () => {
    subscription = claudeSays('{"n":1}');
    const ask = await load(withSubscription);
    expect(await ask(request())).toEqual({ answer: { n: 1 }, input: 1000, output: 100, usd: 0 });
    expect(lines('answers.jsonl')).toMatchObject([{ answer: { n: 1 }, model: 'claude-haiku-5-5' }]);
    expect(spent()).toBe(false);
  });

  it('only the credit key that answered in its place is spend', async () => {
    claude = claudeSays('{"n":1}');
    const ask = await load(withSubscription);
    expect((await ask(request())).usd).toBe(0.00015);
    expect(spend()).toMatchObject([{ k: 'claude', usd: 0.00015 }]);
  });

  it('a cut off answer of the subscription goes on, up to Gemini', async () => {
    subscription = claudeSays('{"n":', 'max_tokens');
    const ask = await load(withSubscription);
    expect((await ask(request())).answer).toEqual({ n: 7 });
    expect(toClaude.map(({ key }) => key)).toEqual(['sub', 'k1', 'k2']);
  });

  it.each([
    ['down', claudeError(503, 'down')],
    ['without quota', claudeError(402, 'quota exhausted')],
  ])('a job of the subscription lane never reaches Gemini, not even with the subscription %s', async (_name, reply) => {
    subscription = reply;
    const ask = await load(withSubscription);
    await expect(ask(request(), 'haiku', 'subscription')).rejects.toThrow(/Claude did not answer|No Claude key/);
    expect(toClaude.map(({ key }) => key)).toEqual(['sub']);
    expect(toGemini).toHaveLength(0);
    expect(spent()).toBe(false);
  });
});

describe('caps', () => {
  it.each([
    ['monthly cap', [{ usd: 6 }, { usd: 4 }], {}, /monthly cap of USD 10/],
    ['monthly cap from the environment', [{ usd: 1 }], { GEMINI_MONTHLY_CAP_USD: '1' }, /monthly cap of USD 1 /],
    ['a cap of 0', [], { GEMINI_MONTHLY_CAP_USD: '0' }, /monthly cap of USD 0/],
    ['a cap that is not a number', [], { GEMINI_MONTHLY_CAP_USD: 'ten' }, /monthly cap of USD NaN/],
    ['cap per run', [{ usd: 2.5, run: 'run-1' }], {}, /USD 2.5 per run/],
  ])('%s reached: Gemini is not called', async (_name, rows, env, message) => {
    spentBefore(rows);
    const ask = await load(env);
    await expect(ask(request())).rejects.toThrow(message);
    expect(toGemini).toHaveLength(0);
  });

  it('what last month or other runs spent does not count against this run', async () => {
    const lastMonth = new Date();
    lastMonth.setUTCDate(0);
    spentBefore([{ usd: 50, t: lastMonth.toISOString() }, { usd: 3 }]);
    const ask = await load();
    expect((await ask(request())).answer).toEqual({ n: 7 });
    expect(spend()).toHaveLength(3);
  });

  it('spend that cannot be read closes Gemini', async () => {
    mkdirSync(join(cwd, '.cache/taxonomy/ai-spend.jsonl'), { recursive: true });
    const ask = await load();
    await expect(ask(request())).rejects.toThrow(/spend unknown/);
    expect(toGemini).toHaveLength(0);
  });
});

describe('what Gemini answers', () => {
  it('gets the pictures inside the request, at the low resolution', async () => {
    const ask = await load();
    await ask(
      request([
        { type: 'text', text: 'Foto 0' },
        { type: 'image', source: { type: 'url', url: `${base}/photo.jpg` } },
      ]),
    );
    expect(toGemini[0].body.contents[0].parts).toEqual([{ text: 'Foto 0' }, { inlineData: { mimeType: 'image/jpeg', data: Buffer.from('picture').toString('base64') } }]);
    expect(toGemini[0].body.generationConfig.mediaResolution).toBe('MEDIA_RESOLUTION_LOW');
  });

  it('a picture that is gone fails with the message photos.ts knows, and nothing is paid', async () => {
    const ask = await load();
    await expect(ask(request([{ type: 'image', source: { type: 'url', url: `${base}/gone.jpg` } }]))).rejects.toThrow('Unable to download');
    expect(toGemini).toHaveLength(0);
  });

  it.each([
    ['blocked', geminiSays('', 'SAFETY'), /SAFETY/],
    ['cut off', geminiSays('{"n":', 'MAX_TOKENS'), /MAX_TOKENS/],
    ['of another shape', geminiSays('{"n":"seven"}'), /parse/],
  ])('an answer %s is not kept, but its cost is', async (_name, reply, message) => {
    gemini = [reply];
    const ask = await load();
    await expect(ask(request())).rejects.toThrow(message);
    expect(spend()).toMatchObject([{ k: 'gemini', usd: 0.00055 }]);
    expect(toGemini).toHaveLength(1);
  });

  it('insists after a 503, not after a 400', async () => {
    const { GeminiFallback } = await import('../scripts/taxonomy/gemini');
    const { SpendLedger } = await import('../scripts/taxonomy/spend');
    const client = () =>
      new GeminiFallback({ apiKey: 'AQ.test', baseUrl: base, monthlyCapUsd: 10, runCapUsd: 10, retryMs: [1, 1], ledger: new SpendLedger(join(cwd, 'spend.jsonl')) });
    gemini = [{ status: 503, body: {} }, geminiSays('{"n":7}')];
    expect((await client().ask('haiku', request())).answer).toEqual({ n: 7 });
    expect(toGemini).toHaveLength(2);
    gemini = [{ status: 400, body: { error: { message: 'bad schema' } } }];
    await expect(client().ask('haiku', request())).rejects.toThrow('bad schema');
    expect(toGemini).toHaveLength(3);
  });

  it.each([
    ['times out', () => Promise.reject(new DOMException('too slow', 'TimeoutError'))],
    ['is cut off halfway', () => Promise.resolve(new Response('{"candidates":[', { status: 200 }))],
  ])('an answer that %s may be billed: it is not asked twice and counts as the longest it could be', async (_name, reply) => {
    const ask = await load({ CLAUDE_CREDIT_KEYS: '' });
    const asked = vi.spyOn(globalThis, 'fetch').mockImplementation(reply);
    await expect(ask(request())).rejects.toThrow('Gemini:');
    expect(asked).toHaveBeenCalledTimes(1);
    // 100 tokens asked for + 1,024 of room to think, at USD 2.5 per million.
    expect(spend()).toMatchObject([{ k: 'gemini', usd: 0.00281 }]);
  });

  it('a key Google rejects is not tried again', async () => {
    gemini = [{ status: 400, body: { error: { code: 400, message: 'API key not valid. '.repeat(20), details: [{ reason: 'API_KEY_INVALID' }] } } }];
    const ask = await load();
    await expect(ask(request('first'))).rejects.toThrow('API key not valid');
    await expect(ask(request('second'))).rejects.toThrow('Gemini: key rejected');
    expect(toGemini).toHaveLength(1);
  });
});
