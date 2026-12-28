import type { SendFailure } from '../mail-relay';
import { absolute } from '../site';
import { ADMIN_PATH } from './path';

/**
 * Who watches the watcher. The sources of the data are checked every 20 minutes
 * from the owner's home (task Antojo-Fuentes), which also sends the WhatsApp
 * messages; with the power or the Internet out there, nobody would say a word.
 * This runs on the site's own server, elsewhere: when no fresh look of the
 * watcher has arrived for two hours, it sends an email. Rules here are pure.
 */
export interface WatchdogMemory {
  /** When the newest look seen so far was made (ms); null: never saw one, and then there is nothing to miss. */
  lastLook: number | null;
  /** Rounds in a row without a fresh look: a single failed read is not a silence. */
  missed: number;
  /** When the last round was (ms): one missed before a gap says nothing about now. */
  roundAt: number | null;
  /** Last email about the silence that is going on; null when all is well. */
  toldAt: number | null;
}

export const ADMIN_ROUND_PATH = '/api/admin/ronda';
export const ADMIN_ROUND_MS = 15 * 60_000;
/** Older than this, a look says nothing about now: the watcher missed three in a row. */
export const FRESH_MS = 70 * 60_000;
/** Rounds further apart than this are not in a row. */
const GAP_MS = 3 * ADMIN_ROUND_MS;
export const SILENCE_MS = 2 * 3_600_000;
const REPEAT_MS = 24 * 3_600_000;

export type Notice = 'silent' | 'back' | null;

export function decide(before: WatchdogMemory, lookAt: number | null, now: number): { memory: WatchdogMemory; notice: Notice } {
  if (lookAt !== null && now - lookAt < FRESH_MS) return { memory: { lastLook: lookAt, missed: 0, roundAt: now, toldAt: null }, notice: before.toldAt === null ? null : 'back' };
  const lastLook = lookAt ?? before.lastLook;
  const inARow = before.roundAt !== null && now - before.roundAt < GAP_MS;
  const missed = inARow ? before.missed + 1 : 1;
  const silent = lastLook !== null && missed > 1 && now - lastLook >= SILENCE_MS && (before.toldAt === null || now - before.toldAt >= REPEAT_MS);
  return { memory: { lastLook, missed, roundAt: now, toldAt: silent ? now : before.toldAt }, notice: silent ? 'silent' : null };
}

export function parseMemory(raw: string): WatchdogMemory {
  const number = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : null);
  let kept: Partial<WatchdogMemory> | null = null;
  try {
    kept = JSON.parse(raw) as Partial<WatchdogMemory> | null;
  } catch {
    // No file yet, or one cut short: start again.
  }
  return { lastLook: number(kept?.lastLook), missed: number(kept?.missed) ?? 0, roundAt: number(kept?.roundAt), toldAt: number(kept?.toldAt) };
}

const clock = (at: number) => new Date(at).toLocaleString('es-UY', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Montevideo' });

export function noticeMail(notice: Exclude<Notice, null>, lastLook: number | null, reached: boolean): { subject: string; text: string } {
  const panel = `Panel: ${absolute(ADMIN_PATH)}`;
  if (notice === 'back') return { subject: 'Antojo: el control de los datos volvió', text: `El control de las fuentes volvió a reportar.\n\n${panel}` };
  const cause = reached
    ? 'El catálogo contesta, así que lo que no corre es el control: revisá la tarea Antojo-Fuentes en la OMEN 15.'
    : 'El catálogo tampoco contesta: puede haber un corte de luz o de internet en casa, o estar apagado el servidor.';
  return {
    subject: 'Antojo: el control de los datos no reporta',
    text: `Último reporte: ${lastLook === null ? 'nunca' : clock(lastLook)}.\n\n${cause}\n\nMientras tanto no salen los avisos por WhatsApp. El sitio sigue mostrando los últimos datos guardados.\n\n${panel}`,
  };
}

export interface WatchdogDeps {
  /** When the watcher last looked (ISO), null when it never did; throws when the catalog does not answer. */
  lastLook: () => Promise<string | null>;
  recall: () => Promise<WatchdogMemory>;
  keep: (memory: WatchdogMemory) => Promise<void>;
  mail: (message: { subject: string; text: string }) => Promise<'sent' | SendFailure>;
  now: () => number;
}

/** One round; the email that left, if any. */
export async function watchdogStep({ lastLook, recall, keep, mail, now }: WatchdogDeps): Promise<Notice> {
  const before = await recall();
  let reached = true;
  const look = await lastLook().catch(() => {
    reached = false;
    return null;
  });
  const { memory, notice } = decide(before, look ? Date.parse(look) : null, now());
  // Kept first, so a folder that cannot be written does not repeat the email on every round; undone when the relay
  // surely did not take it, so the next round sends it. One that may have left is not sent twice.
  await keep(memory);
  if (!notice) return null;
  const outcome = await mail(noticeMail(notice, memory.lastLook, reached));
  if (outcome === 'later') await keep({ ...memory, toldAt: before.toldAt });
  return outcome === 'sent' ? notice : null;
}
