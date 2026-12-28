import 'server-only';
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { relayFromEnv } from '../mail-relay';
import { clockToken } from './clock';
import { verifierFromEnv, type VerifyToken } from './id-token';
import { runStep, type JobDeps, type StepReport } from './job';
import { followMailer } from './mail';
import { newVapidKeys, pushSender, type VapidKeys } from './push';
import { catalogReader, type FollowReader } from './read';
import { FollowStore } from './store';
import { unsubscribeUrl } from './unsubscribe';

/** Everything behind the notices of this process, from the environment (deploy/box13/production.env). */
export interface FollowService {
  store: FollowStore;
  reader: FollowReader;
  verify: VerifyToken;
  /** What a browser needs to accept our push notices. */
  pushKey: string;
  /** Signs the unsubscribe links. */
  signingKey: string;
  job: Omit<JobDeps, 'now' | 'budgetMs'>;
}

/**
 * The keys that sign push notices and unsubscribe links are made here the
 * first time and kept in the store, which only this service can read: no secret
 * to create, copy or rotate by hand. Losing the store loses the follows too, so
 * the keys are worth nothing without it.
 */
export function followService(dir: string, env: Record<string, string | undefined>, reader: FollowReader = catalogReader): FollowService {
  const store = FollowStore.open(dir);
  const vapid = JSON.parse(store.setting('vapid', () => JSON.stringify(newVapidKeys()))) as VapidKeys;
  const signingKey = store.setting('baja', () => randomBytes(32).toString('base64url'));
  const relay = relayFromEnv(env);
  const from = env.FOLLOWS_MAIL_FROM?.trim();
  return {
    store,
    reader,
    verify: verifierFromEnv(env),
    pushKey: vapid.publicKey,
    signingKey,
    job: {
      store,
      reader,
      mail: relay && from ? followMailer(relay, from) : null,
      push: pushSender(vapid),
      unsubscribeUrl: (ref) => unsubscribeUrl(ref, signingKey),
      warm: async (href) => {
        if (env.PORT) await (await fetch(`http://127.0.0.1:${env.PORT}${href}`, { cache: 'no-store', signal: AbortSignal.timeout(15_000) })).arrayBuffer();
      },
      off: env.FOLLOWS_JOB === 'off',
      holder: randomUUID(),
    },
  };
}

let opened: FollowService | null = null;

/** The service of this process; null where FOLLOWS_DIR is not set (a build, a preview). */
export function follows(): FollowService | null {
  const dir = process.env.FOLLOWS_DIR?.trim();
  if (!opened && dir) opened = followService(dir, process.env);
  return opened;
}

/** One step of the daily job, for the clock of this same process only. */
export async function handleRound(request: Request, service: FollowService | null): Promise<Response> {
  const sent = Buffer.from(request.headers.get('x-antojo-ronda') ?? '');
  const own = Buffer.from(clockToken());
  if (sent.length !== own.length || !timingSafeEqual(sent, own)) return new Response(null, { status: 404 });
  if (!service) return Response.json({ more: false });
  const report: StepReport = await runStep(service.job);
  const { read, failed, mails, pushes, waiting } = report;
  if (read + failed + mails + pushes + waiting > 0) {
    const { people, subjects } = service.store.counts();
    console.info(
      `[avisos] ${read} of ${subjects} followed things read (${failed} failed); ${mails} emails and ${pushes} push notices to ${people} people (${waiting} to try again)`,
    );
  }
  return Response.json(report);
}
