import { startClock } from '../clock';

/** What starts the daily job of the notices (lib/follow/job.ts). */
export const ROUND_PATH = '/api/seguir/ronda';

/** Production only, and only with a store. */
export function startFollowClock(env: Record<string, string | undefined> = process.env): void {
  if (!env.FOLLOWS_DIR?.trim() || !env.PORT) return;
  startClock({ path: ROUND_PATH, everyMs: 5 * 60_000, label: '[avisos]' }, env.PORT);
}
