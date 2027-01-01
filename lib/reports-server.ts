import 'server-only';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { answer, overLimit, readForm, type SenderLimits } from './feedback-server';
import { relayFromEnv, sendThroughRelay } from './mail-relay';
import { RateWindow } from './rate-window';
import { isTestReport, REPORT_BODY_MAX_BYTES, reportId, reportsMail, validateReport, validateResults, type ReportRecord, type ReportResult } from './reports';
import { SITE } from './site';

/**
 * /api/reportes, the server half of "Reportar un error" on a product
 * (lib/reports.ts).
 *
 * POST: a visitor's report. Anonymous, with the checks and the per-IP limits
 * of the feedback form; one JSON line in `reports.jsonl`, in FEEDBACK_DIR.
 * GET and PATCH: for the review of GitHub Actions (.github/workflows/reports.yml),
 * which carries a token. This server knows only its SHA-256
 * (REPORTS_TOKEN_SHA256), so the setting is no secret. GET lists the open
 * reports; PATCH says how each one ended, and mails the owner the ones that
 * need a person.
 */

/** Open reports one review reads, oldest first. */
export const REPORTS_PER_REVIEW = 60;
/** A larger file is a flood, not visitors: nothing more is stored until somebody looks. */
const MAX_LINES = 50_000;

type Stored = ({ type: 'report' } & ReportRecord) | ({ type: 'result'; at: string } & ReportResult);

export interface ReportStore {
  add: (record: ReportRecord) => Promise<void>;
  /** Reports without a result, oldest first. */
  open: () => Promise<ReportRecord[]>;
  /** Keeps the results of open reports and gives back those reports. */
  close: (results: readonly ReportResult[], at: Date) => Promise<{ report: ReportRecord; result: ReportResult }[]>;
}

export function reportFile(dir: string): ReportStore {
  const file = join(dir, 'reports.jsonl');
  const read = async (): Promise<Stored[]> => {
    const text = await readFile(file, 'utf8').catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return '';
      throw error;
    });
    return text.split('\n').flatMap((line) => {
      try {
        return line ? [JSON.parse(line) as Stored] : [];
      } catch {
        // A line cut by a stop while it was written: the rest still counts.
        return [];
      }
    });
  };
  const write = async (rows: readonly Stored[]) => {
    await mkdir(dir, { recursive: true, mode: 0o700 });
    await appendFile(file, rows.map((row) => `${JSON.stringify(row)}\n`).join(''), { mode: 0o600 });
  };
  const open = async (): Promise<ReportRecord[]> => {
    const rows = await read();
    const closed = new Set(rows.flatMap((row) => (row.type === 'result' ? [row.id] : [])));
    return rows.flatMap((row) => {
      if (row.type !== 'report' || closed.has(row.id)) return [];
      const { type: _type, ...record } = row;
      return [record];
    });
  };
  return {
    open,
    add: async (record) => {
      if ((await read()).length >= MAX_LINES) throw new Error('the file of reports is full');
      await write([{ type: 'report', ...record }]);
    },
    close: async (results, at) => {
      const waiting = new Map((await open()).map((report) => [report.id, report]));
      const ended = results.flatMap((result) => {
        const report = waiting.get(result.id);
        waiting.delete(result.id);
        return report ? [{ report, result }] : [];
      });
      if (ended.length > 0) await write(ended.map(({ result }) => ({ type: 'result', at: at.toISOString(), ...result })));
      return ended;
    },
  };
}

export interface ReportDeps {
  store: ReportStore | null;
  /** Mails the owner; null when no mail is configured. */
  notify: ((mail: { subject: string; text: string }) => Promise<void>) | null;
  /** SHA-256 of the review's token, in hex; null closes GET and PATCH. */
  tokenHash: string | null;
  now: () => Date;
  random: (size: number) => Uint8Array;
  limits: SenderLimits;
}

export const reportLimits = (): SenderLimits => ({ perMinute: new RateWindow(5, 60_000), perDay: new RateWindow(40, 86_400_000) });

export async function handleReport(request: Request, deps: ReportDeps): Promise<Response> {
  const form = await readForm(request, REPORT_BODY_MAX_BYTES);
  if (form instanceof Response) return form;
  const result = validateReport(form.body);
  if (!result.ok) return answer({ ok: false, error: result.error, field: result.field }, 400);
  // Look saved so the bot moves on; keep nothing.
  if (result.spam) return answer({ ok: true, id: reportId(deps.random(5)) });
  const now = deps.now();
  const refused = overLimit(request, deps.limits, now);
  if (refused) return refused;

  const record: ReportRecord = { id: reportId(deps.random(5)), ...result.value, test: isTestReport(result.value), createdAt: now.toISOString() };
  try {
    if (!deps.store) throw new Error('no store is configured');
    await deps.store.add(record);
  } catch (error) {
    console.error(`[reports] could not store ${record.id}:`, error instanceof Error ? error.message : error);
    return answer({ ok: false, error: 'No pudimos guardar tu reporte ahora. Probá de nuevo en un minuto.' }, 503);
  }
  console.info(`[reports] stored ${record.id}${record.test ? ' (test)' : ''}`);
  return answer({ ok: true, id: record.id });
}

/** True for the token whose SHA-256 is the configured one; compared in constant time. */
function isReview(request: Request, tokenHash: string | null): boolean {
  const token = /^Bearer ([A-Za-z0-9_-]{32,200})$/.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!token || !tokenHash || !/^[0-9a-f]{64}$/.test(tokenHash)) return false;
  return timingSafeEqual(createHash('sha256').update(token).digest(), Buffer.from(tokenHash, 'hex'));
}

export async function listReports(request: Request, deps: ReportDeps): Promise<Response> {
  if (!isReview(request, deps.tokenHash)) return answer({ ok: false }, 401);
  if (!deps.store) return answer({ ok: false }, 503);
  const open = await deps.store.open();
  return answer({ ok: true, open: open.length, reports: open.slice(0, REPORTS_PER_REVIEW) });
}

export async function closeReports(request: Request, deps: ReportDeps): Promise<Response> {
  if (!isReview(request, deps.tokenHash)) return answer({ ok: false }, 401);
  if (!deps.store) return answer({ ok: false }, 503);
  const results = validateResults(await request.json().catch(() => null));
  const ended = await deps.store.close(results, deps.now());
  const waiting = ended.flatMap(({ report, result }) => (result.outcome === 'persona' && !report.test ? [{ report, note: result.note }] : []));
  let mailed = waiting.length === 0;
  if (waiting.length > 0 && deps.notify) {
    try {
      await deps.notify(reportsMail(waiting, SITE.url));
      mailed = true;
    } catch (error) {
      console.error('[reports] mail failed:', error instanceof Error ? error.message : error);
    }
  }
  // The review's run turns red when nobody was told (scripts/reports/close.ts).
  return answer({ ok: true, closed: ended.length, waiting: waiting.length, mailed });
}

/** Store, mail and token from the environment (deploy/box13/production.env). */
export function reportDepsFromEnv(env: Record<string, string | undefined>, limits: SenderLimits): ReportDeps {
  const dir = env.FEEDBACK_DIR?.trim();
  const from = env.FEEDBACK_MAIL_FROM?.trim();
  const to = env.FEEDBACK_MAIL_TO?.trim();
  const relay = from && to ? relayFromEnv(env) : null;
  return {
    store: dir ? reportFile(dir) : null,
    notify: relay && from && to ? ({ subject, text }) => sendThroughRelay(relay, { from: { name: SITE.name, address: from }, to, subject, text, headers: {} }) : null,
    tokenHash: env.REPORTS_TOKEN_SHA256?.trim() || null,
    now: () => new Date(),
    random: (size) => randomBytes(size),
    limits,
  };
}
