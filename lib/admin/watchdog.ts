import { absolute } from '../site';

/**
 * Who watches the watcher. The sources of the data are checked every 20 minutes
 * from the owner's home (task Antojo-Fuentes), which also sends the WhatsApp
 * messages; with the power or the Internet out there, nobody would say a word.
 * This runs on the site's own server, elsewhere: when no fresh look of the
 * watcher has arrived for two hours, it sends an email. Rules here are pure.
 */
export interface WatchdogMemory {
  /** Last time a fresh look was seen (ms); null: never, and then there is nothing to miss. */
  lastGood: number | null;
  /** Last email about the silence that is going on; null when all is well. */
  toldAt: number | null;
}

export const ADMIN_ROUND_PATH = '/api/admin/ronda';
export const ADMIN_ROUND_MS = 15 * 60_000;
/** Older than this, a look says nothing about now: the watcher missed three in a row. */
export const FRESH_MS = 70 * 60_000;
export const SILENCE_MS = 2 * 3_600_000;
const REPEAT_MS = 24 * 3_600_000;

export type Notice = 'silent' | 'back' | null;

export function decide(memory: WatchdogMemory, lookAt: number | null, now: number): { memory: WatchdogMemory; notice: Notice } {
  if (lookAt !== null && now - lookAt < FRESH_MS) return { memory: { lastGood: now, toldAt: null }, notice: memory.toldAt === null ? null : 'back' };
  const { lastGood, toldAt } = memory;
  const silent = lastGood !== null && now - lastGood >= SILENCE_MS && (toldAt === null || now - toldAt >= REPEAT_MS);
  return silent ? { memory: { lastGood, toldAt: now }, notice: 'silent' } : { memory, notice: null };
}

export function parseMemory(raw: string): WatchdogMemory {
  const time = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : null);
  try {
    const { lastGood, toldAt } = JSON.parse(raw) as Partial<WatchdogMemory>;
    return { lastGood: time(lastGood), toldAt: time(toldAt) };
  } catch {
    return { lastGood: null, toldAt: null };
  }
}

const clock = (at: number) => new Date(at).toLocaleString('es-UY', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Montevideo' });

export function noticeMail(notice: Exclude<Notice, null>, lastGood: number | null, reached: boolean): { subject: string; text: string } {
  const panel = `Panel: ${absolute('/admin')}`;
  if (notice === 'back') return { subject: 'Antojo: el control de los datos volvió', text: `El control de las fuentes volvió a reportar.\n\n${panel}` };
  const cause = reached
    ? 'El catálogo contesta, así que lo que no corre es el control: revisá la tarea Antojo-Fuentes en la OMEN 15.'
    : 'El catálogo tampoco contesta: puede haber un corte de luz o de internet en casa, o estar apagado el servidor.';
  return {
    subject: 'Antojo: el control de los datos no reporta',
    text: `Último reporte: ${lastGood === null ? 'nunca' : clock(lastGood)}.\n\n${cause}\n\nMientras tanto no salen los avisos por WhatsApp. El sitio sigue mostrando los últimos datos guardados.\n\n${panel}`,
  };
}

export interface WatchdogDeps {
  /** When the watcher last looked (ISO), null when it never did; throws when the catalog does not answer. */
  lastLook: () => Promise<string | null>;
  recall: () => Promise<WatchdogMemory>;
  keep: (memory: WatchdogMemory) => Promise<void>;
  mail: (message: { subject: string; text: string }) => Promise<void>;
  now: () => number;
}

export async function watchdogStep({ lastLook, recall, keep, mail, now }: WatchdogDeps): Promise<Notice> {
  const before = await recall();
  let reached = true;
  const look = await lastLook().catch(() => {
    reached = false;
    return null;
  });
  const { memory, notice } = decide(before, look ? Date.parse(look) : null, now());
  // Kept only once the email left: one that fails is sent again on the next round.
  if (notice) await mail(noticeMail(notice, before.lastGood, reached));
  await keep(memory);
  return notice;
}
