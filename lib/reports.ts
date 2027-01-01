/**
 * "Reportar un error" on a product or a dish: a wrong price, category, dish,
 * photo or description.
 *
 * Pure (no I/O, no server-only imports): the form (components/report), the
 * route (app/api/reportes via lib/reports-server.ts), the review
 * (scripts/reports) and the tests share these limits, words and checks.
 */
import { cleanPath, cleanText, FEEDBACK_MIN_FILL_MS, isTestMessage, TICKET_CODE, ticketCode } from './feedback';

/** What can be wrong, in the order the form offers it, with what its text box asks. */
export const REPORT_PROBLEMS = {
  precio: { label: 'El precio', ask: '¿Qué precio viste y dónde?', placeholder: 'Por ejemplo: en el local cuesta $ 450.' },
  plato: { label: 'Es otro plato', ask: '¿Qué es?', placeholder: 'Por ejemplo: es un roll de sushi, no un desayuno.' },
  categoria: { label: 'La categoría', ask: '¿Qué categoría corresponde?', placeholder: 'Por ejemplo: va en Sushi.' },
  foto: { label: 'La foto', ask: '¿Qué muestra la foto?', placeholder: 'Por ejemplo: la foto es de una pizza.' },
  descripcion: { label: 'La descripción', ask: '¿Qué dice mal?', placeholder: 'Por ejemplo: no lleva carne.' },
  'no-esta': { label: 'Ya no lo venden', ask: '¿Cómo lo sabés?', placeholder: 'Por ejemplo: pregunté en el local.' },
  otro: { label: 'Otra cosa', ask: '¿Qué está mal?', placeholder: 'Por ejemplo: el local cerró.' },
} as const;
export type ReportProblem = keyof typeof REPORT_PROBLEMS;
export const REPORT_PROBLEM_SLUGS = Object.keys(REPORT_PROBLEMS) as ReportProblem[];

/** Problems of one line of a menu: a dish's page is not one place's price. */
const LINE_ONLY: ReadonlySet<ReportProblem> = new Set(['precio', 'no-esta']);
export const problemsFor = (target: 'line' | 'dish'): ReportProblem[] => REPORT_PROBLEM_SLUGS.filter((problem) => target === 'line' || !LINE_ONLY.has(problem));

export const REPORT_DETAIL_MAX = 500;
export const REPORT_BODY_MAX_BYTES = 8 * 1024;
const NAME_MAX = 200;

/** The line of a menu a report is about. */
export interface ReportLine {
  /** The catalog's id of the product. */
  id: string;
  /** Who sells it: an app branch, or `carta:<Google id>` for a place's own menu. */
  seller: string;
  name: string;
  /** What the page said when it was reported. */
  price: number | null;
}

export interface ReportInput {
  problem: ReportProblem;
  /** Page it was sent from, without its query string. */
  path: string;
  /** Slug of the dish whose page it was sent from. */
  dish?: string;
  line?: ReportLine;
  detail?: string;
}

export interface ReportRecord extends ReportInput {
  id: string;
  /** Starts with "[prueba]": reviewed like any other, and nothing is changed for it. */
  test: boolean;
  createdAt: string;
}

/** How a report ended. */
export const REPORT_OUTCOMES = {
  corregido: 'Corregido',
  'sin-cambios': 'El catálogo coincide con la carta',
  'ya-no-esta': 'La línea ya no está en la carta',
  persona: 'Lo tiene que ver una persona',
} as const;
export type ReportOutcome = keyof typeof REPORT_OUTCOMES;

export interface ReportResult {
  id: string;
  outcome: ReportOutcome;
  /** Why, for whoever reads it later. */
  note: string;
}

export type ReportValidation = { ok: true; spam: false; value: ReportInput } | { ok: true; spam: true } | { ok: false; error: string; field?: 'problem' | 'line' | 'detail' };

const SLUG = /^[a-z0-9ñ]+(-[a-z0-9ñ]+)*$/;
const SELLER = /^(carta:)?[A-Za-z0-9_-]{1,40}$/;
/** A line of a place's own menu has its address in its id: "hasami.uy#b24468077599017d". The longest of the catalog has 168 characters (2027-01-01). */
const PRODUCT_ID = /^[\w:.#/%~+=@-]{1,250}$/;

function cleanLine(value: unknown): ReportLine | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const { id, seller, name, price } = value as Record<string, unknown>;
  if (typeof id !== 'string' || !PRODUCT_ID.test(id) || typeof seller !== 'string' || !SELLER.test(seller) || typeof name !== 'string') return null;
  const clean = cleanText(name).slice(0, NAME_MAX);
  if (!clean) return null;
  return { id, seller, name: clean, price: typeof price === 'number' && Number.isFinite(price) && price >= 0 ? price : null };
}

/** What is missing in the form's own words, or null: "Otra cosa" says nothing without its text. */
export function detailProblem(problem: ReportProblem, raw: string): string | null {
  const length = cleanText(raw).length;
  if (length > REPORT_DETAIL_MAX) return `El texto puede tener hasta ${REPORT_DETAIL_MAX} caracteres.`;
  return problem === 'otro' && length < 5 ? 'Contanos qué está mal.' : null;
}

/** Checks a request body; the same rules run in the form before sending. */
export function validateReport(body: unknown): ReportValidation {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, error: 'No pudimos leer el reporte.' };
  const b = body as Record<string, unknown>;
  if (typeof b.website === 'string' && b.website.trim() !== '') return { ok: true, spam: true };
  if (typeof b.elapsedMs !== 'number' || !Number.isFinite(b.elapsedMs) || b.elapsedMs < FEEDBACK_MIN_FILL_MS) return { ok: true, spam: true };

  const line = b.line === undefined ? undefined : cleanLine(b.line);
  const dish = typeof b.dish === 'string' && b.dish.length <= 120 && SLUG.test(b.dish) ? b.dish : undefined;
  if (line === null || (!line && !dish)) return { ok: false, error: 'Elegí el producto.', field: 'line' };
  const problem = b.problem as ReportProblem;
  if (typeof b.problem !== 'string' || !problemsFor(line ? 'line' : 'dish').includes(problem)) return { ok: false, error: 'Elegí qué está mal.', field: 'problem' };
  const path = cleanPath(b.path);
  if (!path) return { ok: false, error: 'No pudimos leer el reporte.' };
  const raw = typeof b.detail === 'string' ? b.detail : '';
  const wrong = detailProblem(problem, raw);
  if (wrong) return { ok: false, error: wrong, field: 'detail' };
  const detail = cleanText(raw);
  return { ok: true, spam: false, value: { problem, path, ...(dish ? { dish } : {}), ...(line ? { line } : {}), ...(detail ? { detail } : {}) } };
}

/** "REP-7K2QD" from five random bytes. */
export const reportId = (random: Uint8Array): string => `REP-${ticketCode(random)}`;
const REPORT_ID = new RegExp(`^REP-${TICKET_CODE}$`);
export const isReportId = (id: unknown): id is string => typeof id === 'string' && REPORT_ID.test(id);

export const isTestReport = ({ detail }: ReportInput): boolean => isTestMessage(detail ?? '');

/** What the review sends back; anything that does not look like it is dropped. */
export function validateResults(body: unknown): ReportResult[] {
  const results = (body as { results?: unknown } | null)?.results;
  if (!Array.isArray(results)) return [];
  return results.slice(0, 500).flatMap((value: unknown) => {
    const { id, outcome, note } = (value ?? {}) as Record<string, unknown>;
    if (!isReportId(id) || typeof outcome !== 'string' || !Object.hasOwn(REPORT_OUTCOMES, outcome)) return [];
    return [{ id, outcome: outcome as ReportOutcome, note: typeof note === 'string' ? cleanText(note).slice(0, 500) : '' }];
  });
}

/** One notice for the reports of a review that need a person. */
export function reportsMail(waiting: readonly { report: ReportRecord; note: string }[], siteUrl: string): { subject: string; text: string } {
  const one = waiting.length === 1;
  const lines = waiting.flatMap(({ report, note }) => [
    `${report.id} · ${REPORT_PROBLEMS[report.problem].label}`,
    `  Página: ${siteUrl}${report.path}`,
    ...(report.line ? [`  Producto: ${report.line.name} (${report.line.seller}, ${report.line.price ?? 'sin precio'})`] : []),
    ...(report.detail ? [`  Dice: ${report.detail.replace(/\s+/g, ' ')}`] : []),
    `  Por qué no se corrigió: ${note || 'sin dato'}`,
    '',
  ]);
  return {
    subject: `[${waiting[0]?.report.id ?? 'REP'}] Antojo: ${one ? 'un reporte necesita' : `${waiting.length} reportes necesitan`} una persona`,
    text: `La revisión automática no pudo resolver ${one ? 'este reporte' : 'estos reportes'} de productos.\n\n${lines.join('\n')}`,
  };
}
