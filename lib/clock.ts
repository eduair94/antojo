import { randomBytes } from 'node:crypto';

/**
 * Work the site does by itself, without a visitor: a timer of the site's own
 * process, set by instrumentation.ts, that asks the process for one step every
 * few minutes and for the next one at once while there is more to do. The step
 * runs behind a route because the bundle of instrumentation.ts is another copy
 * of every module: the dish index and the catalog's request queue would be in
 * memory twice. No timer of the system, no secret and no change on the server:
 * the job is installed, updated and undone with the site.
 */
export interface Clock {
  /** Route of this site that does one step; answers `{ more?: boolean }`. */
  path: string;
  everyMs: number;
  /** Opens its lines in the journal. */
  label: string;
}

/** A breath between steps, so visitors' pages go first. */
const BREATH_MS = 1_000;
const HEADER = 'x-antojo-ronda';

/** Known only inside this process, by both copies of this module. */
export function clockToken(): string {
  const shared = globalThis as { [key: symbol]: string | undefined };
  return (shared[Symbol.for('antojo.follow.clock')] ??= randomBytes(24).toString('base64url'));
}

export const clockHeaders = () => ({ [HEADER]: clockToken() });

export function startClock({ path, everyMs, label }: Clock, port: string): void {
  const round = async () => {
    let wait = everyMs;
    try {
      const answer = await fetch(`http://127.0.0.1:${port}${path}`, { method: 'POST', headers: clockHeaders(), cache: 'no-store', signal: AbortSignal.timeout(180_000) });
      if (!answer.ok) throw new Error(`the round answered ${answer.status}`);
      if (((await answer.json()) as { more?: boolean }).more) wait = BREATH_MS;
    } catch (error) {
      console.error(`${label} the round did not run:`, error instanceof Error ? error.message : error);
    }
    setTimeout(() => void round(), wait).unref();
  };
  setTimeout(() => void round(), everyMs).unref();
}
