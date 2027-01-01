import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { problemsFor, reportsMail, validateReport, validateResults, type ReportRecord } from '@/lib/reports';
import { closeReports, handleReport, listReports, reportDepsFromEnv, reportFile, reportLimits, type ReportDeps } from '@/lib/reports-server';

const ORIGIN = 'https://antojate.uy';
const TOKEN = 'a'.repeat(43);
const line = { id: 'p-1', seller: '12345', name: 'New York', price: 655 };
const valid = { problem: 'plato', path: '/plato/new-york', dish: 'new-york', line, detail: 'Es un roll de sushi.', elapsedMs: 5000, website: '' };

describe('validateReport', () => {
  it('keeps what the review needs and nothing else', () => {
    const result = validateReport({ ...valid, path: '/plato/new-york?lat=-34.9#x', line: { ...line, extra: 1 }, email: 'ana@example.com' });
    expect(result).toEqual({ ok: true, spam: false, value: { problem: 'plato', path: '/plato/new-york', dish: 'new-york', line, detail: 'Es un roll de sushi.' } });
  });

  it('a page of a dish has no price nor stock of its own', () => {
    expect(problemsFor('dish')).not.toContain('precio');
    expect(validateReport({ ...valid, line: undefined, problem: 'precio' })).toMatchObject({ ok: false, field: 'problem' });
    expect(validateReport({ ...valid, line: undefined, problem: 'categoria' }).ok).toBe(true);
    expect(validateReport({ ...valid, problem: 'precio' }).ok).toBe(true);
  });

  it('refuses what says nothing or does not look right', () => {
    expect(validateReport({ ...valid, line: undefined, dish: undefined })).toMatchObject({ ok: false, field: 'line' });
    expect(validateReport({ ...valid, line: { ...line, seller: '../x' } })).toMatchObject({ ok: false, field: 'line' });
    expect(validateReport({ ...valid, problem: 'toString' })).toMatchObject({ ok: false, field: 'problem' });
    expect(validateReport({ ...valid, problem: 'otro', detail: ' ' })).toMatchObject({ ok: false, field: 'detail' });
    expect(validateReport({ ...valid, detail: 'x'.repeat(501) })).toMatchObject({ ok: false, field: 'detail' });
    expect(validateReport({ ...valid, website: 'x' })).toEqual({ ok: true, spam: true });
    expect(validateReport({ ...valid, elapsedMs: 300 })).toEqual({ ok: true, spam: true });
  });

  it("takes the ids of places' own menus, which have an address in them", () => {
    for (const id of ['hasami.uy#b24468077599017d', 'betrue.com.uy#10e0ca7e6705b187', 'x.com/carta/men%C3%BA_1#a-b'])
      expect(validateReport({ ...valid, line: { ...line, id, seller: 'carta:12206337243860538357' } })).toMatchObject({ ok: true, spam: false, value: { line: { id } } });
    expect(validateReport({ ...valid, line: { ...line, id: 'a b<c>' } }).ok).toBe(false);
  });

  it('reads the results of a review and drops the rest', () => {
    const good = { id: 'REP-12345', outcome: 'corregido', note: 'Va en sushi.' };
    expect(validateResults({ results: [good, { ...good, id: 'x' }, { ...good, outcome: 'constructor' }, null] })).toEqual([good]);
    expect(validateResults(null)).toEqual([]);
  });
});

const headers = { 'content-type': 'application/json', origin: ORIGIN, host: 'antojate.uy', 'cf-connecting-ip': '203.0.113.7' };
const post = (body: unknown, extra: Record<string, string> = {}) =>
  new Request(`${ORIGIN}/api/reportes`, { method: 'POST', headers: { ...headers, ...extra }, body: JSON.stringify(body) });
const review = (method: string, body?: unknown, token = TOKEN) =>
  new Request(`${ORIGIN}/api/reportes`, {
    method,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });

describe('/api/reportes', () => {
  let dir: string;
  let deps: ReportDeps;
  let mails: { subject: string; text: string }[];
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'antojo-reports-'));
    mails = [];
    let made = 0;
    deps = {
      store: reportFile(join(dir, 'nested')),
      notify: async (mail) => void mails.push(mail),
      tokenHash: createHash('sha256').update(TOKEN).digest('hex'),
      now: () => new Date('2027-01-01T12:00:00.000Z'),
      random: () => new Uint8Array([1, 2, 3, 4, ++made]),
      limits: reportLimits(),
    };
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));
  const open = async () => ((await (await listReports(review('GET'), deps)).json()) as { reports: ReportRecord[] }).reports;

  it('keeps a report, lists it to the review and closes it once', async () => {
    const response = await handleReport(post(valid), deps);
    expect([response.status, await response.json()]).toEqual([200, { ok: true, id: 'REP-12341' }]);
    expect(await open()).toEqual([
      { id: 'REP-12341', problem: 'plato', path: '/plato/new-york', dish: 'new-york', line, detail: 'Es un roll de sushi.', test: false, createdAt: '2027-01-01T12:00:00.000Z' },
    ]);
    const results = { results: [{ id: 'REP-12341', outcome: 'corregido', note: 'Va en sushi.' }] };
    expect(await (await closeReports(review('PATCH', results), deps)).json()).toEqual({ ok: true, closed: 1, waiting: 0, mailed: true });
    expect(await (await closeReports(review('PATCH', results), deps)).json()).toMatchObject({ closed: 0 });
    expect(await open()).toEqual([]);
    expect(mails).toEqual([]);
  });

  it('mails the owner the ones that need a person, but not a test', async () => {
    await handleReport(post(valid), deps);
    await handleReport(post({ ...valid, detail: '[prueba] ignorar' }), deps);
    const results = (await open()).map(({ id }) => ({ id, outcome: 'persona', note: 'La carta no lo dice.' }));
    expect(await (await closeReports(review('PATCH', { results }), deps)).json()).toEqual({ ok: true, closed: 2, waiting: 1, mailed: true });
    expect(mails).toHaveLength(1);
    expect(mails[0].subject).toBe('[REP-12341] Antojo: un reporte necesita una persona');
    expect(mails[0].text).toContain('https://antojate.uy/plato/new-york');
  });

  it('says so when the mail could not go out', async () => {
    await handleReport(post(valid), deps);
    const results = [{ id: 'REP-12341', outcome: 'persona', note: '' }];
    expect(await (await closeReports(review('PATCH', { results }), { ...deps, notify: null })).json()).toMatchObject({ closed: 1, waiting: 1, mailed: false });
  });

  it('shows reports only to whoever has the token', async () => {
    await handleReport(post(valid), deps);
    for (const method of ['GET', 'PATCH']) {
      const handler = method === 'GET' ? listReports : closeReports;
      expect((await handler(review(method, undefined, 'b'.repeat(43)), deps)).status).toBe(401);
      expect((await handler(new Request(`${ORIGIN}/api/reportes`, { method }), deps)).status).toBe(401);
      expect((await handler(review(method), { ...deps, tokenHash: null })).status).toBe(401);
    }
  });

  it('keeps nothing from bots, other sites or a flood, and tells the truth when it cannot store', async () => {
    expect((await handleReport(post({ ...valid, website: 'x' }), deps)).status).toBe(200);
    expect((await handleReport(post(valid, { origin: 'https://evil.example' }), deps)).status).toBe(403);
    expect((await handleReport(post({ ...valid, detail: 'x'.repeat(20_000) }), deps)).status).toBe(413);
    expect(await open()).toEqual([]);
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await handleReport(post(valid), deps)).status);
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
    expect((await handleReport(post(valid, { 'cf-connecting-ip': '198.51.100.9' }), { ...deps, store: null })).status).toBe(503);
  });

  it('reads its settings from the environment', () => {
    const env = {
      FEEDBACK_DIR: dir,
      FEEDBACK_MAIL_FROM: 'a@example.com',
      FEEDBACK_MAIL_TO: 'b@example.com',
      FEEDBACK_SMTP_HOST: '127.0.0.1',
      FEEDBACK_SMTP_PORT: '2525',
      REPORTS_TOKEN_SHA256: 'f'.repeat(64),
    };
    expect(reportDepsFromEnv(env, reportLimits())).toMatchObject({ store: expect.anything(), notify: expect.any(Function), tokenHash: 'f'.repeat(64) });
    expect(reportDepsFromEnv({}, reportLimits())).toMatchObject({ store: null, notify: null, tokenHash: null });
  });
});

it('the mail names every report that waits', () => {
  const report = { id: 'REP-12345', problem: 'precio', path: '/local/1', line, test: false, createdAt: 'x' } as ReportRecord;
  const mail = reportsMail(
    [
      { report, note: 'a' },
      { report: { ...report, id: 'REP-67890' }, note: '' },
    ],
    ORIGIN,
  );
  expect(mail.subject).toBe('[REP-12345] Antojo: 2 reportes necesitan una persona');
  expect(mail.text).toContain('REP-67890');
});
