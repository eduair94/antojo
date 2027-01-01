import 'server-only';
import { randomBytes } from 'node:crypto';
import { appendFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { FEEDBACK_BODY_MAX_BYTES, feedbackMail, isTestMessage, ticketId, validateFeedback, type FeedbackRecord } from './feedback';
import { relayFromEnv, sendThroughRelay, type Relay } from './mail-relay';
import { clientIp } from './rate-limit';
import { RateWindow } from './rate-window';
import { sameOrigin } from './same-origin';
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
  limits: SenderLimits & { notices: RateWindow };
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

/** An answer of this route or of /api/reportes: never kept, never indexed. */
export function answer(body: Record<string, unknown>, status = 200, extra: Record<string, string> = {}): Response {
  return Response.json(body, { status, headers: { ...HEADERS, ...extra } });
}

/** What a form of this site sent, or the answer that refuses it: from another site, too long or not JSON. */
export async function readForm(request: Request, maxBytes: number): Promise<{ body: unknown } | Response> {
  if (!sameOrigin(request.headers)) return answer({ ok: false, error: 'Mandalo desde el formulario del sitio.' }, 403);
  const raw = await request.text().catch(() => '');
  if (new TextEncoder().encode(raw).length > maxBytes) return answer({ ok: false, error: 'El mensaje es demasiado largo.' }, 413);
  try {
    return { body: JSON.parse(raw) };
  } catch {
    return answer({ ok: false, error: 'No pudimos leer el mensaje.' }, 400);
  }
}

/** How much one connection may send; counted in memory, the IP is never stored. */
export interface SenderLimits {
  perMinute: RateWindow;
  perDay: RateWindow;
}

/** Counts a message of this connection; the answer that refuses it once it sent too many. */
export function overLimit(request: Request, limits: SenderLimits, now: Date): Response | null {
  const ip = clientIp(request.headers);
  if (limits.perMinute.take(ip, now.getTime()) && limits.perDay.take(ip, now.getTime())) return null;
  const retry = Math.max(limits.perMinute.retryAfter(ip, now.getTime()), 60);
  return answer({ ok: false, error: 'Recibimos muchos mensajes desde tu conexión. Probá de nuevo en un rato.' }, 429, { 'Retry-After': String(retry) });
}

export async function handleFeedback(request: Request, deps: FeedbackDeps): Promise<Response> {
  const form = await readForm(request, FEEDBACK_BODY_MAX_BYTES);
  if (form instanceof Response) return form;
  const { body } = form;

  const result = validateFeedback(body);
  if (!result.ok) return answer({ ok: false, error: result.error, field: result.field }, 400);
  const kind = (body as { kind?: unknown }).kind === 'bug' ? 'bug' : 'suggestion';
  // Look saved so the bot moves on; keep nothing.
  if (result.spam) return answer({ ok: true, id: ticketId(kind, deps.random(5)) });

  const now = deps.now();
  const refused = overLimit(request, deps.limits, now);
  if (refused) return refused;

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
    return answer({ ok: true, id: record.id });
  }

  // Not stored: the mail is the only copy, so the answer waits for it.
  if (notify) {
    try {
      await notify(record);
      console.info(`[feedback] mailed ${record.id} (not stored)`);
      return answer({ ok: true, id: record.id });
    } catch (error) {
      console.error(`[feedback] mail of ${record.id} failed and it was not stored:`, error instanceof Error ? error.message : error);
    }
  }
  return answer({ ok: false, error: 'No pudimos guardar tu mensaje ahora. Probá de nuevo en un minuto.' }, 503);
}

/** Appends each record as one JSON line to `<dir>/feedback.jsonl` (owner-only file). */
export function fileStore(dir: string): (record: FeedbackRecord) => Promise<void> {
  return async (record) => {
    await mkdir(dir, { recursive: true, mode: 0o700 });
    await appendFile(join(dir, 'feedback.jsonl'), `${JSON.stringify(record)}\n`, { mode: 0o600 });
  };
}

/** The owner's notice of one message, through the box's own relay (lib/mail-relay.ts). */
export function smtpNotify(options: Relay & { from: string; to: string }): (record: FeedbackRecord) => Promise<void> {
  return async (record) => {
    const mail = feedbackMail(record, SITE.url);
    await sendThroughRelay(options, {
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
  const from = env.FEEDBACK_MAIL_FROM?.trim();
  const to = env.FEEDBACK_MAIL_TO?.trim();
  const relay = from && to ? relayFromEnv(env) : null;
  return {
    store: dir ? fileStore(dir) : null,
    notify: relay && from && to ? smtpNotify({ ...relay, from, to }) : null,
    defer,
    now: () => new Date(),
    random: (size) => randomBytes(size),
    limits,
  };
}
