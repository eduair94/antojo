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
      const key = (request.headers['x-api-key'] ?? request.headers.authorization?.replace(/^Bearer\s+/i, '')) as string | undefined;
      asked.push({ key, url: request.url!, body: JSON.parse(raw) });
      const reply = replies[key ?? ''] ?? NO_CREDIT;
      // Do not make the credit-key SDK wait through its own retries in these routing tests.
      response.writeHead(reply.status, { 'x-should-retry': 'false' }).end(JSON.stringify(reply.body));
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
  it('a credit key wins and the subscription is not called', async () => {
    replies.one = claudeSays('{"n":1}');
    const ask = await load();
    expect(await ask(request())).toEqual({ answer: { n: 1 }, input: 1000, output: 100 });
    expect(keysAsked()).toEqual(['one']);
  });

  it('the next credit key wins before the subscription', async () => {
    replies.two = claudeSays('{"n":2}');
    const ask = await load();
    expect((await ask(request())).answer).toEqual({ n: 2 });
    expect(keysAsked()).toEqual(['one', 'two']);
  });

  it('after credit exhaustion the subscription gives the same structured answer, and later providers are skipped', async () => {
    const ask = await load({ GEMINI_API_KEY: 'later-provider', OPENAI_API_KEY: 'later-provider' });
    expect(await ask(request())).toEqual({ answer: { n: 7 }, input: 1000, output: 100 });
    expect(keysAsked()).toEqual(['one', 'two', 'subscription']);
  });

  it('a subscription answer is journaled and not requested again', async () => {
    const ask = await load();
    await ask(request());
    expect(await ask(request())).toEqual({ answer: { n: 7 }, input: 0, output: 0 });
    expect(keysAsked()).toEqual(['one', 'two', 'subscription']);
  });

  it('the subscription works without any credit key', async () => {
    const ask = await load({ CLAUDE_CREDIT_KEYS: '' });
    expect((await ask(request())).answer).toEqual({ n: 7 });
    expect(keysAsked()).toEqual(['subscription']);
  });

  it.each([
    ['rate limit', claudeError(429, 'rate limited')],
    ['overload', claudeError(529, 'overloaded')],
  ])('a credit-key %s falls through to the subscription', async (_name, reply) => {
    replies.one = reply;
    replies.two = reply;
    const ask = await load();
    expect((await ask(request())).answer).toEqual({ n: 7 });
    expect(keysAsked()).toEqual(['one', 'two', 'subscription']);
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
  ])('a subscription %s resumes the normal failure path', async (_name, reply) => {
    replies.subscription = reply;
    const ask = await load({ GEMINI_API_KEY: 'later-provider', OPENAI_API_KEY: 'later-provider' });
    await expect(ask(request())).rejects.toThrow(/No Claude key|Claude did not answer/);
    expect(keysAsked()).toEqual(['one', 'two', 'subscription']);
  });

  it('a job of the subscription lane never spends credits, not even when the subscription fails', async () => {
    replies.one = claudeSays('{"n":1}');
    const ask = await load();
    expect((await ask(request(), 'haiku', 'subscription')).answer).toEqual({ n: 7 });
    replies.subscription = claudeError(429, 'rate limited');
    await expect(ask({ ...request(), system: 'other rules' }, 'haiku', 'subscription')).rejects.toThrow(/Claude did not answer/);
    expect(keysAsked()).toEqual(['subscription', 'subscription']);
  });

  it('a malformed credit request keeps its own error and does not call the subscription', async () => {
    replies.one = claudeError(400, 'max_tokens: must be positive');
    const ask = await load();
    await expect(ask(request())).rejects.toThrow(/max_tokens/);
    expect(keysAsked()).toEqual(['one']);
  });
});
