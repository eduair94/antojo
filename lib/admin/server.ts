import 'server-only';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { adminProgress, catalogNow, harvestStatus } from '../catalog';
import { verifierFromEnv } from '../follow/id-token';
import { greetRelay, relayFromEnv, sendFailure, sendThroughRelay, type SendFailure } from '../mail-relay';
import { RateWindow } from '../rate-window';
import { SITE } from '../site';
import { adminsFromEnv } from './access';
import type { AdminApi } from './api';
import type { AdminReport } from './report';
import { parseMemory, type WatchdogDeps } from './watchdog';

/** The panel's numbers, always today's: never the site's stored answers. */
const readReport = (): Promise<AdminReport> =>
  catalogNow(async () => {
    const [progress, harvest] = await Promise.all([
      adminProgress(),
      harvestStatus().catch((error: unknown) => {
        console.error('[admin] the status of the harvester could not be read:', error instanceof Error ? error.message : error);
        return null;
      }),
    ]);
    return { progress, harvest };
  });

let api: AdminApi | null = null;
export const adminApi = (): AdminApi => (api ??= { verify: verifierFromEnv(process.env), admins: adminsFromEnv(process.env), limit: new RateWindow(60, 60_000), read: readReport });

/** Null where ADMIN_DIR or the mail is not set (a build, a preview). */
export function watchdogDeps(env: Record<string, string | undefined> = process.env): WatchdogDeps | null {
  const [dir, from, to] = [env.ADMIN_DIR, env.FEEDBACK_MAIL_FROM, env.FEEDBACK_MAIL_TO].map((value) => value?.trim());
  const relay = relayFromEnv(env);
  if (!dir || !from || !to || !relay) return null;
  const file = join(dir, 'watchdog.json');
  return {
    lastLook: async () => (await catalogNow(adminProgress)).watch?.at ?? null,
    recall: async () => parseMemory(await readFile(file, 'utf8').catch(() => '')),
    keep: async (memory) => {
      await mkdir(dir, { recursive: true });
      // Aside and renamed: two releases share this folder during a deploy.
      const draft = `${file}.${process.pid}`;
      await writeFile(draft, JSON.stringify(memory));
      await rename(draft, file);
    },
    mail: async ({ subject, text }) => {
      const failed = (error: unknown, outcome: SendFailure) => {
        console.error(`[admin] the email did not leave (${outcome}):`, error instanceof Error ? error.message : error);
        return outcome;
      };
      try {
        await greetRelay(relay);
      } catch (error) {
        return failed(error, 'later');
      }
      return sendThroughRelay(relay, { from: { name: SITE.name, address: from }, to, subject, text }).then(
        () => 'sent' as const,
        (error: unknown) => failed(error, sendFailure(error)),
      );
    },
    now: Date.now,
  };
}
