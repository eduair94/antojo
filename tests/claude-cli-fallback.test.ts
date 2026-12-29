import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

/** One local server stands in for the paid keys and the subscription gateway. */
interface Reply {
  status: number;
  body: unknown;
}
interface Asked {
  key: string | undefined;
  url: string;
  body: any;
}

let server: Server;
let base: string;
let cwd: string;
let asked: Asked[];
let replies: Record<string, Reply>;
let listedModels: string[];

const NO_CREDIT: Reply = { status: 400, body: { type: 'error', error: { type: 'x', message: 'Your credit balance is too low to access the Anthropic API.' } } };
const claudeError = (status: number, message: string): Reply => ({ status, body: { type: 'error', error: { type: 'x', message } } });
const GEMINI_SAYS: Reply = {
  status: 200,
  body: { candidates: [{ content: { parts: [{ text: '{"n":9}' }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 100 } },
};
const claudeSays = (text: string, stopReason = 'end_turn'): Reply => ({
  status: 200,
  body: {
    id: 'm',
    type: 'message',
    role: 'assistant',
    model: 'claude-haiku-5-5',
    content: text ? [{ type: 'text', text }] : [],
    stop_reason: stopReason,
    usage: { input_tokens: 1000, output_tokens: 100 },
  },
});

beforeAll(async () => {
  server = createServer((request, response) => {
    let raw = '';
    request.on('data', (chunk) => (raw += chunk));
    request.on('end', () => {
      response.setHeader('content-type', 'application/json');
      if (request.method === 'GET') {
        return response.end(JSON.stringify({ data: listedModels.map((id) => ({ id })), has_more: false }));
      }
      const key = (request.headers['x-api-key'] ?? request.headers['x-goog-api-key'] ?? request.headers.authorization?.replace(/^Bearer\s+/i, '')) as string | undefined;
      asked.push({ key, url: request.url!, body: JSON.parse(raw) });
      const reply = replies[key ?? ''] ?? NO_CREDIT;
      // Do not make the credit-key SDK wait through its own retries in these routing tests.
      response.writeHead(reply.status, { 'x-should-retry': 'false' }).end(typeof reply.body === 'string' ? reply.body : JSON.stringify(reply.body));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => server.close());

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'claude-cli-'));
  vi.spyOn(process, 'cwd').mockReturnValue(cwd);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  asked = [];
  listedModels = [];
  replies = { one: NO_CREDIT, two: NO_CREDIT, subscription: claudeSays('{"n":7}') };
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  rmSync(cwd, { recursive: true, force: true });
});

/** Loads the central wrapper afresh, as a script with these credentials would. */
async function load(env: Record<string, string> = {}) {
  const values = {
    CLAUDE_CREDIT_KEYS: 'one=one,two=two',
    ANTHROPIC_API_KEY: '',
    ANTHROPIC_BASE_URL: base,
    CLAUDE_CLI_API_KEY: 'subscription',
    CLAUDE_CLI_API_BASE_URL: base,
    GEMINI_API_KEY: '',
    GEMINI_BASE_URL: base,
    ...env,
  };
  for (const [name, value] of Object.entries(values)) vi.stubEnv(name, value);
  vi.resetModules();
  return (await import('../scripts/taxonomy/claude')).askClaude;
}

type Ask = Awaited<ReturnType<typeof load>>;
const request = (): Parameters<Ask>[0] => ({
  max_tokens: 100,
  system: 'rules',
  output_config: { effort: 'low', format: zodOutputFormat(z.object({ n: z.number() })) },
  messages: [{ role: 'user', content: 'question' }],
});
const keysAsked = () => asked.map(({ key }) => key);

describe('Claude provider routing', () => {
  it('the subscription answers first and no credit is spent', async () => {
    replies.one = claudeSays('{"n":1}');
    const ask = await load({ GEMINI_API_KEY: 'later-provider', OPENAI_API_KEY: 'later-provider' });
    expect(await ask(request())).toEqual({ answer: { n: 7 }, input: 1000, output: 100, usd: 0 });
    expect(keysAsked()).toEqual(['subscription']);
  });

  it('an answer is journaled and not requested again', async () => {
    const ask = await load();
    await ask(request());
    expect(await ask(request())).toEqual({ answer: { n: 7 }, input: 0, output: 0, usd: 0 });
    expect(keysAsked()).toEqual(['subscription']);
  });

  it('works without any credit key, and without the subscription', async () => {
    const ask = await load({ CLAUDE_CREDIT_KEYS: '' });
    expect((await ask(request())).answer).toEqual({ n: 7 });
    expect(keysAsked()).toEqual(['subscription']);

    asked = [];
    replies.one = claudeSays('{"n":1}');
    const credits = await load({ CLAUDE_CLI_API_KEY: '' });
    expect((await credits({ ...request(), system: 'other rules' })).answer).toEqual({ n: 1 });
    expect(keysAsked()).toEqual(['one']);
  });

  it('uses the latest model listed by the subscription gateway', async () => {
    listedModels = ['claude-haiku-9-9'];
    const ask = await load();
    expect((await ask(request())).answer).toEqual({ n: 7 });
    expect(asked.find(({ key }) => key === 'subscription')?.body.model).toBe('claude-haiku-9-9');
  });

  it.each([
    ['rejected auth', claudeError(401, 'invalid x-api-key')],
    ['quota', claudeError(402, 'quota exhausted')],
    ['rate limit', claudeError(429, 'rate limited')],
    ['server failure', claudeError(500, 'down')],
    ['truncated answer', claudeSays('{"n":', 'max_tokens')],
    ['empty answer', claudeSays('')],
  ])('after a subscription %s a credit key answers, with none Gemini does, and without its key the normal failure path runs', async (_name, reply) => {
    replies.subscription = reply;
    replies.two = claudeSays('{"n":2}');
    const ask = await load({ GEMINI_API_KEY: 'later-provider', OPENAI_API_KEY: 'later-provider' });
    expect((await ask(request())).answer).toEqual({ n: 2 });
    expect(keysAsked()).toEqual(['subscription', 'one', 'two']);

    asked = [];
    replies.two = NO_CREDIT;
    replies['later-provider'] = GEMINI_SAYS;
    expect((await ask({ ...request(), system: 'third rules' })).answer).toEqual({ n: 9 });
    expect(keysAsked().at(-1)).toBe('later-provider');

    const alone = await load();
    await expect(alone({ ...request(), system: 'other rules' })).rejects.toThrow(/No Claude key|Claude did not answer/);
  });

  it('waits when the gateway asks to slow down, instead of spending credits', async () => {
    replies.one = claudeSays('{"n":1}');
    replies.subscription = { status: 429, body: '<html>429 Too Many Requests</html>' };
    const ask = await load();
    const answer = ask(request());
    await vi.waitFor(() => expect(keysAsked()).toEqual(['subscription']), { timeout: 4_000 });
    replies.subscription = claudeSays('{"n":7}');
    expect((await answer).answer).toEqual({ n: 7 });
    expect(keysAsked()).toEqual(['subscription', 'subscription']);
  }, 15_000);

  it('a job of the subscription lane never spends credits, not even when the subscription fails', async () => {
    replies.one = claudeSays('{"n":1}');
    const ask = await load();
    expect((await ask(request(), 'haiku', 'subscription')).answer).toEqual({ n: 7 });
    replies.subscription = claudeError(429, 'rate limited');
    await expect(ask({ ...request(), system: 'other rules' }, 'haiku', 'subscription')).rejects.toThrow(/Claude did not answer/);
    expect(keysAsked()).toEqual(['subscription', 'subscription']);
  });

  it('a malformed credit request keeps its own error and does not go on to the next key', async () => {
    replies.subscription = claudeError(503, 'down');
    replies.one = claudeError(400, 'max_tokens: must be positive');
    const ask = await load();
    await expect(ask(request())).rejects.toThrow(/max_tokens/);
    expect(keysAsked()).toEqual(['subscription', 'one']);
  });
});
