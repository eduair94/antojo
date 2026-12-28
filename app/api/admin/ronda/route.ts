import { watchdogDeps } from '@/lib/admin/server';
import { watchdogStep } from '@/lib/admin/watchdog';
import { fromOwnClock } from '@/lib/clock-caller';

/** One look of the watchdog (lib/admin/watchdog.ts), asked by the clock of this same process; 404 for anybody else. */
export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  if (!fromOwnClock(request)) return new Response(null, { status: 404 });
  const deps = watchdogDeps();
  const notice = deps ? await watchdogStep(deps) : null;
  if (notice) console.info(`[admin] email sent: the watcher is ${notice}`);
  return Response.json({ more: false });
}
