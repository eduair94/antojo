import { join } from 'node:path';
import { isReportId, type ReportRecord, type ReportResult } from '../../lib/reports';
import { ROOT, env } from '../taxonomy/common';

/** The site's side of the review: /api/reportes with the review's token (lib/reports-server.ts). */

export const REPORTS_DIR = join(ROOT, '.cache', 'reports');
/** How each report of this run ended, until the corrections are saved and close.ts sends it. */
export const RESULTS_FILE = join(REPORTS_DIR, 'results.json');

async function call<T>(method: 'GET' | 'PATCH', body?: unknown): Promise<T> {
  const response = await fetch(`${env('SITE_URL', 'https://antojate.uy')}/api/reportes`, {
    method,
    headers: { Authorization: `Bearer ${env('REPORTS_TOKEN')}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`/api/reportes answered ${response.status} to ${method}`);
  return (await response.json()) as T;
}

/** Without the ones whose number is not one: it goes to a public log. */
export const openReports = async (): Promise<ReportRecord[]> => (await call<{ reports: ReportRecord[] }>('GET')).reports.filter(({ id }) => isReportId(id));

export const sendResults = (results: ReportResult[]) => call<{ closed: number; waiting: number; mailed: boolean }>('PATCH', { results });
