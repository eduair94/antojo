import { startClock } from '../clock';
import { ADMIN_ROUND_MS, ADMIN_ROUND_PATH } from './watchdog';

/** Production only: where ADMIN_DIR keeps what was already told. */
export function startAdminClock(env: Record<string, string | undefined> = process.env): void {
  if (!env.ADMIN_DIR?.trim() || !env.PORT) return;
  startClock({ path: ADMIN_ROUND_PATH, everyMs: ADMIN_ROUND_MS, label: '[admin]' }, env.PORT);
}
