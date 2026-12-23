import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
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
const cwd = mkdtempSync(join(tmpdir(), 'paid-'));

beforeAll(async () => {
  server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      response.setHeader('content-type', 'application/json');
      if (request.method === 'GET') return response.end(JSON.stringify({ data: [], has_more: false }));
      const n = Number(/question (\d+)/.exec(body)?.[1]);
      asked.push(n);
      if (onQuestion?.(n)) return;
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
  rmSync(cwd, { recursive: true, force: true });
});

function run() {
  const child = spawn(
    process.execPath,
    ['--import', pathToFileURL(join(process.cwd(), 'node_modules/tsx/dist/loader.mjs')).href, join(process.cwd(), 'tests/fixtures/ask-ten.ts')],
    {
      cwd,
      env: { ...process.env, CLAUDE_CREDIT_KEYS: 'test=not-a-key', ANTHROPIC_BASE_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}` },
    },
  );
  let output = '';
  child.stdout.on('data', (chunk) => (output += chunk));
  child.stderr.on('data', (chunk) => (output += chunk));
  return { child, ended: new Promise<string>((resolve) => child.on('close', () => resolve(output))) };
}

it('a run killed halfway pays only for the rest when it is repeated', async () => {
  const first = run();
  // Killed without warning while the seventh question is in the air.
  onQuestion = (n) => n === 6 && first.child.kill('SIGKILL');
  await first.ended;
  expect(asked).toEqual([0, 1, 2, 3, 4, 5, 6]);

  asked = [];
  onQuestion = null;
  const output = await run().ended;
  expect(asked).toEqual([6, 7, 8, 9]);
  expect(output).toContain('answers 0,1,2,3,4,5,6,7,8,9');
  expect(output).toContain('6 answers from an earlier run, not paid again');
}, 60_000);
