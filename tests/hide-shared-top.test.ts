import { execFile, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

/** On Windows plain `bash` may be WSL's, which sees another network: Git's. */
const BASH = process.platform === 'win32' ? 'C:/Program Files/Git/bin/bash.exe' : 'bash';
const usable = process.platform === 'win32' ? existsSync(BASH) : spawnSync(BASH, ['-c', 'command -v curl']).status === 0;

const document = '0123456789abcdef0123';
const link = (key: string) => `https://antojate.uy/tops/compartido/${document}-${key}?fbclid=1`;
const UPDATED = '2026-12-28T10:00:00.123456Z';

describe.runIf(usable)('scripts/hide-shared-top.sh', () => {
  let server: Server;
  let there: string | null;
  let writes: { url: string; body: string }[];
  beforeAll(async () => {
    server = createServer((request, response) => {
      let body = '';
      request.on('data', (chunk) => (body += chunk));
      request.on('end', () => {
        if (request.method === 'PATCH') writes.push({ url: request.url!, body });
        response.statusCode = there ? 200 : 404;
        // As Firestore writes it, on several lines.
        response.end(JSON.stringify(there ? { name: 'x', fields: { key: { stringValue: there } }, updateTime: UPDATED } : { error: {} }, null, 2));
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  });
  beforeEach(() => {
    writes = [];
  });
  afterAll(() => new Promise((resolve) => server.close(resolve)));

  const run = (...args: string[]) =>
    new Promise<{ code: number; text: string }>((resolve) => {
      const env = { ...process.env, ACCESS_TOKEN: 'x', FIRESTORE_API: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
      execFile(BASH, ['scripts/hide-shared-top.sh', ...args], { env }, (error, stdout, stderr) => resolve({ code: error ? 1 : 0, text: stdout + stderr }));
    });

  it('hides the top of the link, and puts it back', async () => {
    there = 'aaaaaaaaaa';
    expect(await run(link('aaaaaaaaaa'))).toMatchObject({ code: 0 });
    expect(await run(link('aaaaaaaaaa'), '--show')).toMatchObject({ code: 0 });
    expect(writes.map(({ body }) => JSON.parse(body).fields.hidden.booleanValue)).toEqual([true, false]);
    expect(writes[0].url).toContain(`/antojo_shared_tops/${document}?updateMask.fieldPaths=hidden&currentDocument.updateTime=${UPDATED}`);
  });

  it('touches nothing when another top took its place, or there is none', async () => {
    there = 'bbbbbbbbbb';
    expect((await run(link('aaaaaaaaaa'))).text).toContain('Nothing changed');
    there = null;
    expect(await run(link('aaaaaaaaaa'))).toMatchObject({ code: 1 });
    expect(await run('https://antojate.uy/tops/pizzas')).toMatchObject({ code: 1 });
    expect(writes).toEqual([]);
  });
});
