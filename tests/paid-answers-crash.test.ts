import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, expect, it } from 'vitest';

/** A stand-in for the Claude API that counts what it is asked, i.e. what would be paid. */
let server: Server;
let asked: number[] = [];
let onQuestion: ((n: number) => boolean) | null = null;
/** Every key out of credit: the questions are then Gemini's. */
let noCredit = false;
const root = mkdtempSync(join(tmpdir(), 'paid-'));

beforeAll(async () => {
  server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      response.setHeader('content-type', 'application/json');
      if (request.method === 'GET') return response.end(JSON.stringify({ data: [], has_more: false }));
      const isGemini = request.url!.includes(':generateContent');
      if (noCredit && !isGemini) {
        response.statusCode = 400;
        return response.end(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: 'Your credit balance is too low' } }));
      }
      const n = Number(/question (\d+)/.exec(body)?.[1]);
      asked.push(n);
      if (onQuestion?.(n)) return;
      if (isGemini) {
        return response.end(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify({ n }) }] }, finishReason: 'STOP' }],
            usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 100 },
          }),
        );
      }
      response.end(
        JSON.stringify({
          id: 'msg',
          type: 'message',
          role: 'assistant',
          model: 'claude-haiku-test',
          content: [{ type: 'text', text: JSON.stringify({ n }) }],
          stop_reason: 'end_turn',
          stop_sequence: null,
          usage: { input_tokens: 1, output_tokens: 1 },
        }),
      );
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
});
afterAll(() => {
  server.close();
  rmSync(root, { recursive: true, force: true });
});

function run(cwd: string) {
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const child = spawn(
    process.execPath,
    ['--import', pathToFileURL(join(process.cwd(), 'node_modules/tsx/dist/loader.mjs')).href, join(process.cwd(), 'tests/fixtures/ask-ten.ts')],
    {
      cwd,
      env: { ...process.env, CLAUDE_CLI_API_KEY: '', CLAUDE_CREDIT_KEYS: 'test=not-a-key', ANTHROPIC_BASE_URL: url, GEMINI_API_KEY: 'not-a-key', GEMINI_BASE_URL: url },
    },
  );
  let output = '';
  child.stdout.on('data', (chunk) => (output += chunk));
  child.stderr.on('data', (chunk) => (output += chunk));
  return { child, ended: new Promise<string>((resolve) => child.on('close', () => resolve(output))) };
}

it.each([
  ['Claude', false],
  ['Gemini', true],
])(
  'a run killed halfway pays only for the rest when it is repeated (%s)',
  async (name, withoutCredit) => {
    const cwd = join(root, name);
    mkdirSync(cwd);
    asked = [];
    noCredit = withoutCredit;
    const first = run(cwd);
    // Killed without warning while the seventh question is in the air.
    onQuestion = (n) => n === 6 && first.child.kill('SIGKILL');
    await first.ended;
    expect(asked).toEqual([0, 1, 2, 3, 4, 5, 6]);

    asked = [];
    onQuestion = null;
    const output = await run(cwd).ended;
    expect(asked).toEqual([6, 7, 8, 9]);
    expect(output).toContain('answers 0,1,2,3,4,5,6,7,8,9');
    expect(output).toContain('6 answers from an earlier run, not paid again');
    // Who answered is on record, and said out loud when it was not Claude.
    const kept = readFileSync(join(cwd, '.cache/taxonomy/answers.jsonl'), 'utf8').trim().split('\n');
    expect(kept.map((line) => (JSON.parse(line) as { model: string }).model)).toEqual(Array(10).fill(withoutCredit ? 'gemini-3.5-flash-lite' : 'claude-haiku-test'));
    expect(output.includes('10 answers of this run are from gemini-3.5-flash-lite, not Claude')).toBe(withoutCredit);
  },
  60_000,
);
