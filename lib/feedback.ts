/**
 * "¿Algo para mejorar?": the suggestion box and the bug report of every page.
 *
 * Pure (no I/O, no server-only imports): the dialog (components/feedback), the
 * route (app/api/feedback via lib/feedback-server.ts) and the tests share these
 * limits, words and checks, so the browser and the server never disagree.
 */

export const FEEDBACK_KINDS = ['suggestion', 'bug'] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];

/** Where the form was opened from (analytics and the stored record); `link` = a `#sugerencia` / `#reportar-error` deep link, `top` = "Reportar" on a top somebody shared. */
export const FEEDBACK_SOURCES = ['footer', 'menu', 'error', 'link', 'top'] as const;
export type FeedbackSource = (typeof FEEDBACK_SOURCES)[number];

export const FEEDBACK_MESSAGE_MIN = 10;
export const FEEDBACK_MESSAGE_MAX = 4000;
/** The counter shows up once this few characters are left. */
export const FEEDBACK_COUNTER_FROM = 400;
export const FEEDBACK_EMAIL_MAX = 254;
/** A person needs longer than this to type a message; a faster send is a bot. */
export const FEEDBACK_MIN_FILL_MS = 2000;
/** Anything bigger than this is not this form (4000 characters of UTF-8 plus the technical data). */
export const FEEDBACK_BODY_MAX_BYTES = 24 * 1024;
const PATH_MAX = 300;

/** Words of each kind, in the site's only language. */
export const FEEDBACK_COPY: Record<FeedbackKind, { entry: string; title: string; label: string; placeholder: string; prefix: string }> = {
  suggestion: {
    entry: 'Enviar una sugerencia',
    title: 'Enviar una sugerencia',
    label: '¿Qué mejorarías?',
    placeholder: 'Un plato que no encontraste, un filtro que te falta, algo que se entiende mal…',
    prefix: 'SUG',
  },
  bug: {
    entry: 'Reportar un error',
    title: 'Reportar un error',
    label: '¿Qué pasó y qué esperabas que pasara?',
    placeholder: 'Por ejemplo: busqué «chivito» en Pocitos y no aparecía ningún local.',
    prefix: 'BUG',
  },
};

/** Reporting what a visitor published: the same form as a bug, in its own words. */
export const REPORT_TOP_COPY = {
  title: 'Reportar este top',
  label: '¿Qué tiene de malo?',
  placeholder: 'Por ejemplo: insulta a alguien, es publicidad o tiene datos personales.',
};

/** The report with the page it is about: without it nobody can take anything down. */
export function topReport(path: string, message: string): string {
  const which = `\n\nTop compartido: ${path}`;
  return message.slice(0, FEEDBACK_MESSAGE_MAX - which.length) + which;
}

export const FEEDBACK_HEADING = '¿Algo para mejorar?';

/** Deep links that open the form preset (mails, error pages and notices link to them). */
export const FEEDBACK_HASH: Record<FeedbackKind, string> = { suggestion: '#sugerencia', bug: '#reportar-error' };

export function kindFromHash(hash: string): FeedbackKind | null {
  for (const kind of FEEDBACK_KINDS) if (hash === FEEDBACK_HASH[kind]) return kind;
  return null;
}

/** What the "Adjuntar datos técnicos" box sends, and nothing else (the hint lists the same). */
export interface FeedbackTech {
  /** Page path, never its query string or hash (they hold searches and coordinates). */
  path: string;
  /** Commit of the site's build. */
  version?: string;
  /** Viewport, "390x844". */
  screen?: string;
  /** Browser language, "es-UY". */
  language?: string;
  /** The visitor's clock when sending, ISO 8601. */
  time?: string;
}

export const FEEDBACK_TECH_HINT = 'Va la página (sin lo que sigue a «?» o «#»), la versión del sitio, el navegador, el tamaño de la pantalla, el idioma y la hora.';

export interface FeedbackInput {
  kind: FeedbackKind;
  source: FeedbackSource;
  message: string;
  email?: string;
  tech?: FeedbackTech;
}

export type FeedbackValidation =
  | { ok: true; spam: false; value: FeedbackInput }
  /** Honeypot filled or sent faster than a person types: answer as if saved, keep nothing. */
  | { ok: true; spam: true }
  | { ok: false; error: string; field?: 'kind' | 'message' | 'email' };

/** Control characters other than tab and newline. */
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
/** One address, no spaces, no characters that could start a second header or address. */
const EMAIL = /^[^\s@<>()[\]",;:\\]+@[^\s@<>()[\]",;:\\]+\.[^\s@<>()[\]",;:\\]{2,}$/;
const PATH_LIKE = /^\/[A-Za-z0-9\-._~%!$&'()*+,;=:@/]*$/;
const VERSION = /^[0-9a-f]{7,40}$/;
const SCREEN = /^\d{2,5}x\d{2,5}$/;
const LANGUAGE = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8}){0,3}$/;

/** Text as it is kept: one kind of line break, no control characters, no space around. */
export function cleanText(value: string): string {
  return value.replace(/\r\n?/g, '\n').replace(CONTROL, '').trim();
}

/** The path part of a page address, or undefined when it does not look like one. */
export function cleanPath(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const path = value.split(/[?#]/)[0].trim();
  if (!path || path.length > PATH_MAX || !PATH_LIKE.test(path)) return undefined;
  return path;
}

function cleanTech(value: unknown): FeedbackTech | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const raw = value as Record<string, unknown>;
  const path = cleanPath(raw.path);
  if (!path) return undefined;
  const tech: FeedbackTech = { path };
  if (typeof raw.version === 'string' && VERSION.test(raw.version)) tech.version = raw.version;
  if (typeof raw.screen === 'string' && SCREEN.test(raw.screen)) tech.screen = raw.screen;
  if (typeof raw.language === 'string' && LANGUAGE.test(raw.language)) tech.language = raw.language;
  if (typeof raw.time === 'string' && raw.time.length <= 40 && Number.isFinite(Date.parse(raw.time))) tech.time = raw.time;
  return tech;
}

/** Checks a request body; the same rules run in the dialog before sending. */
export function validateFeedback(body: unknown): FeedbackValidation {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, error: 'No pudimos leer el mensaje.' };
  const b = body as Record<string, unknown>;

  if (typeof b.website === 'string' && b.website.trim() !== '') return { ok: true, spam: true };
  if (typeof b.elapsedMs !== 'number' || !Number.isFinite(b.elapsedMs) || b.elapsedMs < FEEDBACK_MIN_FILL_MS) return { ok: true, spam: true };

  const kind = b.kind;
  if (typeof kind !== 'string' || !(FEEDBACK_KINDS as readonly string[]).includes(kind)) {
    return { ok: false, error: 'Elegí si es una sugerencia o un error.', field: 'kind' };
  }
  const source = typeof b.source === 'string' && (FEEDBACK_SOURCES as readonly string[]).includes(b.source) ? (b.source as FeedbackSource) : 'link';

  const messageError = messageProblem(typeof b.message === 'string' ? b.message : '');
  if (messageError) return { ok: false, error: messageError, field: 'message' };
  const message = cleanText(b.message as string);

  let email: string | undefined;
  if (b.email !== undefined && b.email !== null && b.email !== '') {
    const emailError = emailProblem(typeof b.email === 'string' ? b.email : '');
    if (emailError) return { ok: false, error: emailError, field: 'email' };
    email = (b.email as string).trim();
  }

  const value: FeedbackInput = { kind: kind as FeedbackKind, source, message };
  if (email) value.email = email;
  if (kind === 'bug') {
    const tech = cleanTech(b.tech);
    if (tech) value.tech = tech;
  }
  return { ok: true, spam: false, value };
}

/** What is wrong with a message, in words for the visitor, or null. */
export function messageProblem(raw: string): string | null {
  const length = cleanText(raw).length;
  if (length < FEEDBACK_MESSAGE_MIN) return `Contanos un poco más (al menos ${FEEDBACK_MESSAGE_MIN} caracteres).`;
  if (length > FEEDBACK_MESSAGE_MAX) return `El mensaje puede tener hasta ${FEEDBACK_MESSAGE_MAX} caracteres.`;
  return null;
}

/** What is wrong with an optional email, or null (an empty one is fine). */
export function emailProblem(raw: string): string | null {
  const email = raw.trim();
  if (!email) return null;
  if (email.length > FEEDBACK_EMAIL_MAX || !EMAIL.test(email)) return 'Revisá el correo: parece incompleto.';
  return null;
}

/** Crockford base32: no I, L, O or U, so a ticket number read aloud is not misheard. */
const TICKET_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
/** The code of a ticket, as a regular expression. */
export const TICKET_CODE = '[0-9A-HJKMNP-TV-Z]{5}';
export const TICKET_PATTERN = new RegExp(`^(SUG|BUG)-${TICKET_CODE}$`);

/** "7K2QD" from five random bytes. */
export function ticketCode(random: Uint8Array): string {
  if (random.length < 5) throw new RangeError('a ticket needs 5 random bytes');
  let code = '';
  for (let i = 0; i < 5; i++) code += TICKET_ALPHABET[random[i] & 31];
  return code;
}

/** "SUG-7K2QD" / "BUG-…" from five random bytes. */
export const ticketId = (kind: FeedbackKind, random: Uint8Array): string => `${FEEDBACK_COPY[kind].prefix}-${ticketCode(random)}`;

/** A message that starts with "[prueba]" is a test of the form: stored closed, read by nobody. */
export function isTestMessage(message: string): boolean {
  return /^\[prueba\]/i.test(message.trim());
}

export interface FeedbackRecord extends FeedbackInput {
  id: string;
  status: 'open' | 'closed';
  test: boolean;
  /** Only for a bug report that attached the technical data. */
  userAgent?: string;
  createdAt: string;
}

const KIND_LABEL: Record<FeedbackKind, string> = { suggestion: 'Sugerencia', bug: 'Error reportado' };

/** The owner's notice of one message: subject "[SUG-XXXXX] Antojo: <start of the message>". */
export function feedbackMail(record: FeedbackRecord, siteUrl: string): { subject: string; text: string } {
  const oneLine = record.message.replace(/\s+/g, ' ').trim();
  const start = oneLine.length > 60 ? `${oneLine.slice(0, 59)}…` : oneLine;
  const lines = [
    `${KIND_LABEL[record.kind]} ${record.id} en ${siteUrl}`,
    '',
    record.message,
    '',
    record.email ? `Correo: ${record.email} (responder a este mensaje le contesta a la persona)` : 'Sin correo: no pidió respuesta.',
    `Abierto desde: ${record.source}`,
    `Fecha: ${record.createdAt}`,
  ];
  if (record.tech) {
    lines.push('', 'Datos técnicos:', `  Página: ${record.tech.path}`);
    if (record.tech.version) lines.push(`  Versión: ${record.tech.version}`);
    if (record.userAgent) lines.push(`  Navegador: ${record.userAgent}`);
    if (record.tech.screen) lines.push(`  Pantalla: ${record.tech.screen}`);
    if (record.tech.language) lines.push(`  Idioma: ${record.tech.language}`);
    if (record.tech.time) lines.push(`  Hora del visitante: ${record.tech.time}`);
  }
  return { subject: `[${record.id}] Antojo: ${start}`, text: `${lines.join('\n')}\n` };
}
