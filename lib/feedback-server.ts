import 'server-only';
import { randomBytes } from 'node:crypto';
import { appendFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { FEEDBACK_BODY_MAX_BYTES, feedbackMail, isTestMessage, ticketId, validateFeedback, type FeedbackRecord } from './feedback';
import { RateWindow } from './rate-window';
import { SITE } from './site';

/**
 * POST /api/feedback, the server half of "¿Algo para mejorar?" (lib/feedback.ts).
 *
 * Anonymous. Checks: same origin, size, the shared validation, a honeypot and a
 * minimum fill time (both answered as if saved), and a per-IP limit kept in
 * memory (the IP is never stored). Every message is stored first, as one JSON
 * line in FEEDBACK_DIR on box13, then mailed to FEEDBACK_MAIL_TO after the answer
 * (Reply-To = the visitor's address), so a mail failure never loses a message nor
 * shows the visitor an error. Only when it could not be stored is the mail the
 * one copy, and then the answer waits for it.
 */

export interface FeedbackDeps {
  /** Null when no store is configured. */
  store: ((record: FeedbackRecord) => Promise<void>) | null;
  /** Null when no mail is configured. */
  notify: ((record: FeedbackRecord) => Promise<void>) | null;
  /** Runs work after the answer is sent (next/server `after` in the route). */
  defer: (task: () => Promise<void>) => void;
  now: () => Date;
  random: (size: number) => Uint8Array;
  limits: { perMinute: RateWindow; perDay: RateWindow; notices: RateWindow };
}

export const FEEDBACK_PER_IP_PER_MINUTE = 5;
export const FEEDBACK_PER_IP_PER_DAY = 30;
/** Mails to the owner per hour, whatever the number of senders: a burst cannot flood the inbox. */
export const FEEDBACK_NOTICES_PER_HOUR = 30;

export function feedbackLimits() {
  return {
    perMinute: new RateWindow(FEEDBACK_PER_IP_PER_MINUTE, 60_000),
    perDay: new RateWindow(FEEDBACK_PER_IP_PER_DAY, 86_400_000),
    notices: new RateWindow(FEEDBACK_NOTICES_PER_HOUR, 3_600_000),
  };
}

const HEADERS = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' };

function json(body: Record<string, unknown>, status = 200, extra: Record<string, string> = {}): Response {
  return Response.json(body, { status, headers: { ...HEADERS, ...extra } });
}

/** The visitor's address as Cloudflare saw it; the tunnel is the only way in. */
function clientIp(headers: Headers): string {
  return headers.get('cf-connecting-ip')?.trim() || headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

/** A browser posting from one of this site's own pages (the Origin header is always sent on a POST). */
function sameOrigin(headers: Headers): boolean {
  const origin = headers.get('origin');
  if (!origin) return false;
  let host: string;
  try {
    host = new URL(origin).host;
  } catch {
    return false;
  }
  const allowed = [headers.get('x-forwarded-host'), headers.get('host'), new URL(SITE.url).host].filter(Boolean);
  return allowed.includes(host);
}

export async function handleFeedback(request: Request, deps: FeedbackDeps): Promise<Response> {
  if (!sameOrigin(request.headers)) return json({ ok: false, error: 'Mandalo desde el formulario del sitio.' }, 403);

  const raw = await request.text().catch(() => '');
  if (new TextEncoder().encode(raw).length > FEEDBACK_BODY_MAX_BYTES) return json({ ok: false, error: 'El mensaje es demasiado largo.' }, 413);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ ok: false, error: 'No pudimos leer el mensaje.' }, 400);
  }

  const result = validateFeedback(body);
  if (!result.ok) return json({ ok: false, error: result.error, field: result.field }, 400);
  const kind = (body as { kind?: unknown }).kind === 'bug' ? 'bug' : 'suggestion';
  // Look saved so the bot moves on; keep nothing.
  if (result.spam) return json({ ok: true, id: ticketId(kind, deps.random(5)) });

  const ip = clientIp(request.headers);
  const now = deps.now();
  if (!deps.limits.perMinute.take(ip, now.getTime()) || !deps.limits.perDay.take(ip, now.getTime())) {
    const retry = Math.max(deps.limits.perMinute.retryAfter(ip, now.getTime()), 60);
    return json({ ok: false, error: 'Recibimos muchos mensajes desde tu conexión. Probá de nuevo en un rato.' }, 429, { 'Retry-After': String(retry) });
  }

  const value = result.value;
  const test = isTestMessage(value.message);
  const record: FeedbackRecord = {
    id: ticketId(value.kind, deps.random(5)),
    ...value,
    status: test ? 'closed' : 'open',
    test,
    createdAt: now.toISOString(),
  };
  if (value.tech) {
    const userAgent = request.headers.get('user-agent')?.slice(0, 300);
    if (userAgent) record.userAgent = userAgent;
  }

  let stored = false;
  if (deps.store) {
    try {
      await deps.store(record);
      stored = true;
    } catch (error) {
      console.error(`[feedback] could not store ${record.id}:`, error instanceof Error ? error.message : error);
    }
  }
  const notify = deps.notify;

  if (stored) {
    console.info(`[feedback] stored ${record.id}${test ? ' (test)' : ''}`);
    if (notify && deps.limits.notices.take('owner', now.getTime())) {
      deps.defer(async () => {
        try {
          await notify(record);
          console.info(`[feedback] mailed ${record.id}`);
        } catch (error) {
          console.error(`[feedback] mail of ${record.id} failed:`, error instanceof Error ? error.message : error);
        }
      });
    }
    return json({ ok: true, id: record.id });
  }

  // Not stored: the mail is the only copy, so the answer waits for it.
  if (notify) {
    try {
      await notify(record);
      console.info(`[feedback] mailed ${record.id} (not stored)`);
      return json({ ok: true, id: record.id });
    } catch (error) {
      console.error(`[feedback] mail of ${record.id} failed and it was not stored:`, error instanceof Error ? error.message : error);
    }
  }
  return json({ ok: false, error: 'No pudimos guardar tu mensaje ahora. Probá de nuevo en un minuto.' }, 503);
}

const LOOPBACK = new Set(['127.0.0.1', '::1', 'localhost']);

/** Appends each record as one JSON line to `<dir>/feedback.jsonl` (owner-only file). */
export function fileStore(dir: string): (record: FeedbackRecord) => Promise<void> {
  return async (record) => {
    await mkdir(dir, { recursive: true, mode: 0o700 });
    await appendFile(join(dir, 'feedback.jsonl'), `${JSON.stringify(record)}\n`, { mode: 0o600 });
  };
}

/**
 * Mail through the box's own relay: box13's 127.0.0.1:2525 is a tunnel to
 * Postfix on 104, which signs and delivers (SPF of the sender's domain lists
 * it). Plain SMTP without login, so only a loopback host is accepted.
 */
export function smtpNotify(options: { host: string; port: number; from: string; to: string }): (record: FeedbackRecord) => Promise<void> {
  return async (record) => {
    const { createTransport } = await import('nodemailer');
    const transport = createTransport({
      host: options.host,
      port: options.port,
      secure: false,
      // The relay's certificate is the panel's self-signed one; the hop never leaves the machine.
      ignoreTLS: true,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
    const mail = feedbackMail(record, SITE.url);
    await transport.sendMail({
      from: { name: SITE.name, address: options.from },
      to: options.to,
      ...(record.email ? { replyTo: record.email } : {}),
      subject: mail.subject,
      text: mail.text,
      headers: { 'X-Antojo-Ticket': record.id },
    });
  };
}

/** Store and mail from the environment (deploy/box13/production.env, the secret FEEDBACK_MAIL_TO). */
export function feedbackDepsFromEnv(env: Record<string, string | undefined>, defer: FeedbackDeps['defer'], limits: FeedbackDeps['limits']): FeedbackDeps {
  const dir = env.FEEDBACK_DIR?.trim();
  const host = env.FEEDBACK_SMTP_HOST?.trim();
  const port = Number(env.FEEDBACK_SMTP_PORT ?? 25);
  const from = env.FEEDBACK_MAIL_FROM?.trim();
  const to = env.FEEDBACK_MAIL_TO?.trim();
  let notify: FeedbackDeps['notify'] = null;
  if (host && from && to && Number.isInteger(port) && port > 0) {
    if (LOOPBACK.has(host)) notify = smtpNotify({ host, port, from, to });
    else console.warn(`[feedback] FEEDBACK_SMTP_HOST ${host} is not a loopback address: mail is off (the relay is used without login)`);
  }
  return {
    store: dir ? fileStore(dir) : null,
    notify,
    defer,
    now: () => new Date(),
    random: (size) => randomBytes(size),
    limits,
  };
}
