import { randomBytes } from 'node:crypto';

/**
 * What starts the daily job (lib/follow/job.ts): a timer of the site's own
 * process, set by instrumentation.ts, that asks the process for one step every
 * few minutes and for the next one at once while there is more to do. The step
 * runs behind a route because the bundle of instrumentation.ts is another copy
 * of every module: the dish index and the catalog's request queue would be in
 * memory twice. No timer of the system, no secret and no change on the server:
 * the job is installed, updated and undone with the site.
 */
export const ROUND_PATH = '/api/seguir/ronda';
const EVERY_MS = 5 * 60_000;
/** A breath between steps, so visitors' pages go first. */
const BREATH_MS = 1_000;

/** Known only inside this process, by both copies of this module. */
export function clockToken(): string {
  const shared = globalThis as { [key: symbol]: string | undefined };
  return (shared[Symbol.for('antojo.follow.clock')] ??= randomBytes(24).toString('base64url'));
}

/** Production only, and only with a store. `FOLLOWS_JOB=off` stops the notices and keeps the rest. */
export function startFollowClock(env: Record<string, string | undefined> = process.env): void {
  if (!env.FOLLOWS_DIR?.trim() || !env.PORT || env.FOLLOWS_JOB === 'off') return;
  const round = async () => {
    let wait = EVERY_MS;
    try {
      const answer = await fetch(`http://127.0.0.1:${env.PORT}${ROUND_PATH}`, {
        method: 'POST',
        headers: { 'x-antojo-ronda': clockToken() },
        cache: 'no-store',
        signal: AbortSignal.timeout(180_000),
      });
      if (!answer.ok) throw new Error(`the round answered ${answer.status}`);
      if (((await answer.json()) as { more?: boolean }).more) wait = BREATH_MS;
    } catch (error) {
      console.error('[avisos] the round did not run:', error instanceof Error ? error.message : error);
    }
    setTimeout(() => void round(), wait).unref();
  };
  setTimeout(() => void round(), EVERY_MS).unref();
}
