import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanPath, feedbackMail, isTestMessage, kindFromHash, TICKET_PATTERN, ticketId, topReport, validateFeedback, type FeedbackRecord } from '@/lib/feedback';
import { feedbackDepsFromEnv, feedbackLimits, fileStore, handleFeedback, type FeedbackDeps } from '@/lib/feedback-server';
import { RateWindow } from '@/lib/rate-window';

const ORIGIN = 'https://antojo.cambio-uruguay.com';
const valid = { kind: 'suggestion', source: 'footer', message: 'Me gustaría filtrar por barrio y precio a la vez.', elapsedMs: 5000, website: '' };

describe('validateFeedback', () => {
  it('accepts a report of a shared top, which says which one', () => {
    const message = topReport('/tops/compartido/abc-def', 'Insulta a una persona.');
    const result = validateFeedback({ ...valid, kind: 'bug', source: 'top', message });
    expect(result).toEqual({ ok: true, spam: false, value: { kind: 'bug', source: 'top', message: 'Insulta a una persona.\n\nTop compartido: /tops/compartido/abc-def' } });
    const long = topReport('/tops/compartido/x', 'a'.repeat(4000));
    expect(validateFeedback({ ...valid, message: long }).ok).toBe(true);
    expect(long.endsWith('/tops/compartido/x')).toBe(true);
  });

  it('accepts a suggestion and trims it', () => {
    const result = validateFeedback({ ...valid, message: '  Me gustaría filtrar por barrio.\r\n  ', email: ' ana@example.com ' });
    expect(result).toEqual({ ok: true, spam: false, value: { kind: 'suggestion', source: 'footer', message: 'Me gustaría filtrar por barrio.', email: 'ana@example.com' } });
  });

  it('accepts a bug with its technical data and drops the query string and hash of the path', () => {
    const result = validateFeedback({
      ...valid,
      kind: 'bug',
      tech: { path: '/buscar?q=pizza&lat=-34.9&lng=-56.1#x', version: '059aaa5', screen: '390x844', language: 'es-UY', time: '2026-12-20T19:00:00.000Z', cookie: 'x' },
    });
    expect(result.ok && !result.spam && result.value.tech).toEqual({ path: '/buscar', version: '059aaa5', screen: '390x844', language: 'es-UY', time: '2026-12-20T19:00:00.000Z' });
  });

  it('keeps no technical data on a suggestion, and drops fields that do not look right', () => {
    const suggestion = validateFeedback({ ...valid, tech: { path: '/buscar' } });
    expect(suggestion.ok && !suggestion.spam && suggestion.value.tech).toBeUndefined();
    const bug = validateFeedback({ ...valid, kind: 'bug', tech: { path: '/plato/milanesa', version: 'DROP TABLE', screen: 'huge', language: '<script>', time: 'ayer' } });
    expect(bug.ok && !bug.spam && bug.value.tech).toEqual({ path: '/plato/milanesa' });
  });

  it('refuses a message too short or too long', () => {
    expect(validateFeedback({ ...valid, message: 'corto' })).toMatchObject({ ok: false, field: 'message' });
    expect(validateFeedback({ ...valid, message: 'x'.repeat(4001) })).toMatchObject({ ok: false, field: 'message' });
    expect(validateFeedback({ ...valid, message: 'x'.repeat(4000) }).ok).toBe(true);
  });

  it('refuses an unknown kind and a bad email', () => {
    expect(validateFeedback({ ...valid, kind: 'praise' })).toMatchObject({ ok: false, field: 'kind' });
    expect(validateFeedback({ ...valid, email: 'ana@' })).toMatchObject({ ok: false, field: 'email' });
    expect(validateFeedback({ ...valid, email: 'ana@example.com\r\nBcc: x@y.com' })).toMatchObject({ ok: false, field: 'email' });
  });

  it('treats a filled honeypot or a send faster than a person types as spam', () => {
    expect(validateFeedback({ ...valid, website: 'https://spam.example' })).toEqual({ ok: true, spam: true });
    expect(validateFeedback({ ...valid, elapsedMs: 800 })).toEqual({ ok: true, spam: true });
    expect(validateFeedback({ ...valid, elapsedMs: undefined })).toEqual({ ok: true, spam: true });
  });

  it('falls back to "link" for an unknown source', () => {
    const result = validateFeedback({ ...valid, source: 'elsewhere' });
    expect(result.ok && !result.spam && result.value.source).toBe('link');
  });
});

describe('helpers', () => {
  it('makes SUG- and BUG- ticket numbers', () => {
    expect(ticketId('suggestion', new Uint8Array([0, 1, 31, 32, 255]))).toBe('SUG-01Z0Z');
    expect(ticketId('bug', new Uint8Array([10, 11, 12, 13, 14]))).toMatch(TICKET_PATTERN);
  });

  it('reads the deep links and the path', () => {
    expect(kindFromHash('#sugerencia')).toBe('suggestion');
    expect(kindFromHash('#reportar-error')).toBe('bug');
    expect(kindFromHash('#contenido')).toBeNull();
    expect(cleanPath('/local/123?x=1')).toBe('/local/123');
    expect(cleanPath('https://evil.example/')).toBeUndefined();
  });

  it('spots test messages', () => {
    expect(isTestMessage('[prueba] ignorar')).toBe(true);
    expect(isTestMessage('  [PRUEBA] ignorar')).toBe(true);
    expect(isTestMessage('Una prueba de verdad')).toBe(false);
  });

  it('writes the owner mail with the ticket, the start of the message and the technical data', () => {
    const record: FeedbackRecord = {
      id: 'BUG-7K2QD',
      kind: 'bug',
      source: 'footer',
      message: `La búsqueda de chivito en Pocitos no muestra locales y debería mostrar al menos los de la rambla, ${'que son muchos '.repeat(5)}`,
      email: 'ana@example.com',
      tech: { path: '/buscar', version: '059aaa5' },
      userAgent: 'Mozilla/5.0',
      status: 'open',
      test: false,
      createdAt: '2026-12-20T19:00:00.000Z',
    };
    const mail = feedbackMail(record, ORIGIN);
    expect(mail.subject.startsWith('[BUG-7K2QD] Antojo: La búsqueda de chivito')).toBe(true);
    expect(mail.subject.length).toBeLessThanOrEqual('[BUG-7K2QD] Antojo: '.length + 60);
    expect(mail.text).toContain('Correo: ana@example.com');
    expect(mail.text).toContain('Página: /buscar');
    expect(mail.text).toContain('Navegador: Mozilla/5.0');
  });
});

describe('RateWindow', () => {
  it('allows max hits per window and resets after it', () => {
    const window = new RateWindow(2, 1000);
    expect([window.take('a', 0), window.take('a', 10), window.take('a', 20)]).toEqual([true, true, false]);
    expect(window.take('b', 20)).toBe(true);
    expect(window.retryAfter('a', 500)).toBe(1);
    expect(window.take('a', 1000)).toBe(true);
  });

  it('forgets old keys instead of growing without bound', () => {
    const window = new RateWindow(1, 1000, 3);
    for (const key of ['a', 'b', 'c', 'd', 'e']) window.take(key, 0);
    expect(window.take('e', 1)).toBe(false);
    expect(window.take('a', 1)).toBe(true);
  });
});

function request(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(`${ORIGIN}/api/feedback`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ORIGIN, host: 'antojo.cambio-uruguay.com', 'cf-connecting-ip': '203.0.113.7', 'user-agent': 'Vitest/1', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

function fakeDeps(overrides: Partial<FeedbackDeps> = {}) {
  const stored: FeedbackRecord[] = [];
  const mailed: FeedbackRecord[] = [];
  const deferred: (() => Promise<void>)[] = [];
  const deps: FeedbackDeps = {
    store: async (record) => {
      stored.push(record);
    },
    notify: async (record) => {
      mailed.push(record);
    },
    defer: (task) => {
      deferred.push(task);
    },
    now: () => new Date('2026-12-20T19:00:00.000Z'),
    random: () => new Uint8Array([1, 2, 3, 4, 5]),
    limits: feedbackLimits(),
    ...overrides,
  };
  return { deps, stored, mailed, runDeferred: () => Promise.all(deferred.map((task) => task())) };
}

describe('handleFeedback', () => {
  it('stores first, answers with the ticket, then mails', async () => {
    const { deps, stored, mailed, runDeferred } = fakeDeps();
    const response = await handleFeedback(request({ ...valid, email: 'ana@example.com' }), deps);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, id: 'SUG-12345' });
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-robots-tag')).toBe('noindex');
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ id: 'SUG-12345', kind: 'suggestion', status: 'open', test: false, email: 'ana@example.com', createdAt: '2026-12-20T19:00:00.000Z' });
    expect(stored[0].userAgent).toBeUndefined();
    expect(mailed).toHaveLength(0);
    await runDeferred();
    expect(mailed).toHaveLength(1);
  });

  it('keeps the user agent only for a bug with technical data, and closes test messages', async () => {
    const { deps, stored } = fakeDeps();
    await handleFeedback(request({ ...valid, kind: 'bug', message: '[prueba] ignorar este mensaje', tech: { path: '/buscar?q=x' } }), deps);
    expect(stored[0]).toMatchObject({ id: 'BUG-12345', status: 'closed', test: true, userAgent: 'Vitest/1', tech: { path: '/buscar' } });
  });

  it('still answers ok and keeps the message when the mail fails', async () => {
    const { deps, stored, runDeferred } = fakeDeps({
      notify: async () => {
        throw new Error('relay down');
      },
    });
    const response = await handleFeedback(request(valid), deps);
    expect(response.status).toBe(200);
    expect(stored).toHaveLength(1);
    await expect(runDeferred()).resolves.toBeDefined();
  });

  it('waits for the mail when the message could not be stored, and fails when neither works', async () => {
    const broken = async () => {
      throw new Error('disk full');
    };
    const mailOnly = fakeDeps({ store: broken });
    const saved = await handleFeedback(request(valid), mailOnly.deps);
    expect(saved.status).toBe(200);
    expect(mailOnly.mailed).toHaveLength(1);

    const nothing = fakeDeps({ store: broken, notify: null });
    const failed = await handleFeedback(request(valid), nothing.deps);
    expect(failed.status).toBe(503);
  });

  it('answers ok to spam and keeps nothing', async () => {
    const { deps, stored } = fakeDeps();
    const honeypot = await handleFeedback(request({ ...valid, website: 'x' }), deps);
    const fast = await handleFeedback(request({ ...valid, elapsedMs: 100 }), deps);
    expect([honeypot.status, fast.status]).toEqual([200, 200]);
    expect(stored).toHaveLength(0);
  });

  it('refuses other origins, bad bodies and invalid fields', async () => {
    const { deps, stored } = fakeDeps();
    expect((await handleFeedback(request(valid, { origin: 'https://evil.example' }), deps)).status).toBe(403);
    expect((await handleFeedback(request('{nope'), deps)).status).toBe(400);
    expect((await handleFeedback(request({ ...valid, message: 'x'.repeat(30_000) }), deps)).status).toBe(413);
    const invalid = await handleFeedback(request({ ...valid, email: 'no' }), deps);
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toMatchObject({ ok: false, field: 'email' });
    expect(stored).toHaveLength(0);
  });

  it('limits each IP per minute without storing it', async () => {
    const { deps, stored } = fakeDeps();
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await handleFeedback(request(valid), deps)).status);
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
    expect((await handleFeedback(request(valid, { 'cf-connecting-ip': '198.51.100.9' }), deps)).status).toBe(200);
    expect(JSON.stringify(stored)).not.toContain('203.0.113.7');
  });

  it('caps the owner mails per hour', async () => {
    const { deps, runDeferred, mailed } = fakeDeps({ limits: { ...feedbackLimits(), notices: new RateWindow(2, 3_600_000) } });
    for (let i = 0; i < 3; i++) await handleFeedback(request(valid, { 'cf-connecting-ip': `198.51.100.${i}` }), deps);
    await runDeferred();
    expect(mailed).toHaveLength(2);
  });
});

describe('configuration', () => {
  let dir: string | undefined;
  afterEach(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
    dir = undefined;
  });

  it('appends one JSON line per message', async () => {
    dir = await mkdtemp(join(tmpdir(), 'antojo-feedback-'));
    const store = fileStore(join(dir, 'nested'));
    const record = { id: 'SUG-12345', kind: 'suggestion', source: 'footer', message: 'hola mundo!', status: 'open', test: false, createdAt: 'x' } as FeedbackRecord;
    await store(record);
    await store({ ...record, id: 'SUG-67890' });
    const lines = (await readFile(join(dir, 'nested', 'feedback.jsonl'), 'utf8')).trim().split('\n');
    expect(lines.map((line) => JSON.parse(line).id)).toEqual(['SUG-12345', 'SUG-67890']);
  });

  it('turns mail on only with a loopback relay, a sender and a destination', () => {
    const limits = feedbackLimits();
    const defer = () => {};
    const full = {
      FEEDBACK_DIR: '/tmp/x',
      FEEDBACK_SMTP_HOST: '127.0.0.1',
      FEEDBACK_SMTP_PORT: '2525',
      FEEDBACK_MAIL_FROM: 'antojo@example.com',
      FEEDBACK_MAIL_TO: 'owner@example.com',
    };
    expect(feedbackDepsFromEnv(full, defer, limits).notify).not.toBeNull();
    expect(feedbackDepsFromEnv({ ...full, FEEDBACK_MAIL_TO: '' }, defer, limits).notify).toBeNull();
    expect(feedbackDepsFromEnv({ ...full, FEEDBACK_SMTP_HOST: 'smtp.example.com' }, defer, limits).notify).toBeNull();
    expect(feedbackDepsFromEnv({}, defer, limits).store).toBeNull();
  });
});
