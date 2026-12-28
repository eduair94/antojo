import 'server-only';
import { digestItems, digestMail, digestPush, type DigestMail, type PushMessage } from './digest';
import { uyDay } from './news';
import type { FollowReader } from './read';
import type { PushOutcome } from './push';
import type { Device, FollowStore, Notice } from './store';

/**
 * The daily job behind the notices, in short steps: each call reads some of
 * what is followed, or sends some notices, and says whether there is more. The
 * clock of the server calls it (lib/follow/clock.ts); it can stop between any two
 * lines and the next call goes on, in this release or the next one. Tested end
 * to end in tests/follow-job.test.ts with a fake catalog, mail server and push
 * service.
 *
 * Every followed thing is read once a day however many people follow it, so the
 * cost grows with what is followed, not with who follows. Measured on the live
 * catalog: see "What the job costs" in deploy/box13/README.md.
 */
/** `later`: surely not taken. `lost`: nobody knows whether it was. */
export type MailOutcome = 'sent' | 'later' | 'refused' | 'lost';

export interface JobDeps {
  store: FollowStore;
  reader: FollowReader;
  /** Null when this server sends no mail. */
  mail: ((to: string, mail: DigestMail, unsubscribeUrl: string) => Promise<MailOutcome>) | null;
  push: (device: Device, message: PushMessage) => Promise<PushOutcome>;
  unsubscribeUrl: (ref: string) => string;
  /** Opens a page of the site, so it is drawn again before somebody comes from a notice: a cached page shows its old prices to the first visitor. */
  warm?: (href: string) => Promise<void>;
  /** Stopped by hand (FOLLOWS_JOB=off): nothing is read nor sent, and what has to be forgotten still is. */
  off?: boolean;
  /** This process: two releases overlap in a deploy and only one works. */
  holder: string;
  now?: () => number;
  budgetMs?: number;
}

export interface StepReport {
  read: number;
  failed: number;
  mails: number;
  pushes: number;
  /** Notices nobody took; they are tried again. */
  waiting: number;
  /** There is work left that can be done now. */
  more: boolean;
}

/** Uruguay's hours. Reading starts early; notices leave when the shops of the evening are being chosen, never at night. */
export const READ_FROM = 7;
export const SEND_FROM = 11;
/** From here on notices leave even if some reading is still missing: those news wait for tomorrow. */
export const SEND_ANYWAY = 18;
export const QUIET_FROM = 21;

/** Emails a day, all accounts together: a mistake here must not become a flood from a domain other sites also use. */
export const MAX_MAILS_A_DAY = 3_000;
const READERS = 3;
const RETRY_MS = 3_600_000;
const LEASE_MS = 120_000;
const BUDGET_MS = 40_000;

const hourOf = (ms: number) => new Date(ms - 3 * 3_600_000).getUTCHours();
const said = (error: unknown) => (error instanceof Error ? error.message : String(error));

export async function runStep({
  store,
  reader,
  mail,
  push,
  unsubscribeUrl,
  warm = async () => {},
  off = false,
  holder,
  now = Date.now,
  budgetMs = BUDGET_MS,
}: JobDeps): Promise<StepReport> {
  const report: StepReport = { read: 0, failed: 0, mails: 0, pushes: 0, waiting: 0, more: false };
  const started = now();
  const hour = hourOf(started);
  if (hour < READ_FROM || hour >= QUIET_FROM || !store.hold('ronda', holder, started, LEASE_MS)) return report;
  const today = uyDay(started);
  const inTime = () => now() - started < budgetMs;

  try {
    await store.housekeep(today, started);
    if (off || store.subjects() === 0) return report;

    if (store.toRead(today, now(), 1).length > 0) {
      if (await reader.ready()) await readSome();
      else report.waiting++;
    }
    const unread = store.toRead(today, now(), 1).length > 0;
    if (hour >= SEND_FROM && (!unread || hour >= SEND_ANYWAY)) {
      await tellSome('mail');
      await tellSome('push');
    }
    report.more ||= unread && report.read + report.failed > 0;
    return report;
  } finally {
    store.release('ronda', holder);
  }

  async function readSome() {
    const queue = store.toRead(today, now(), 500);
    const changed: string[] = [];
    const worker = async () => {
      while (queue.length > 0 && inTime()) {
        const id = queue.shift()!;
        const kind = id.slice(0, id.indexOf(':'));
        try {
          const reading = await reader.read(id, store.memory(id), today);
          if (reading) {
            const saved = store.saveReading(id, reading, today, now());
            // A search is drawn for each visitor: there is no page to draw again.
            if (saved && reading.news.length > 0 && kind !== 'busqueda') changed.push(store.hrefOf(id)!);
          } else store.saveGone(id, today);
          report.read++;
        } catch (error) {
          // The id may hold somebody's search: the log says the kind only.
          console.warn(`[avisos] could not read a followed ${kind}: ${said(error)}`);
          store.readAgainAt(id, now() + RETRY_MS);
          report.failed++;
        }
      }
    };
    await Promise.all(Array.from({ length: READERS }, worker));
    // One by one, after the readings: what they brought is on disk by now. A busy day ends the reading late, so this has as long again.
    for (const href of new Set(changed)) {
      if (now() - started > 2 * budgetMs) return;
      await warm(href).catch(() => {});
    }
  }

  async function tellSome(channel: Notice['channel']) {
    if (channel === 'mail' && (!mail || store.mailRests(now()))) return;
    let left = channel === 'mail' ? MAX_MAILS_A_DAY - store.mailsToday(today) : Infinity;
    for (const uid of store.toTell(channel, today, now(), 1_000)) {
      if (!inTime()) {
        report.more = true;
        return;
      }
      if (left-- <= 0) {
        console.warn(`[avisos] ${MAX_MAILS_A_DAY} emails today: the rest wait for tomorrow`);
        return;
      }
      // The lease is short and sending is slow: keep it, or stop if another process has it.
      if (!store.hold('ronda', holder, now(), LEASE_MS)) return;
      const notice = store.claim(uid, channel, today, now());
      if (!notice) continue;
      const outcome = channel === 'mail' ? await sendMail(notice) : await sendPush(notice);
      if (outcome === 'later') {
        store.giveBack(notice, now() + RETRY_MS);
        report.waiting++;
        // Nobody answered: the next person would wait for the same.
        if (channel === 'mail') return;
      } else store.settle(notice, outcome === 'lost' ? 'refused' : outcome);
      if (outcome === 'lost') {
        // A relay that takes the message and hangs up would eat everybody's news, one by one.
        store.restMail(now() + RETRY_MS);
        return;
      }
      if (outcome === 'sent') report[channel === 'mail' ? 'mails' : 'pushes']++;
    }
  }

  async function sendMail(notice: Notice): Promise<MailOutcome> {
    const url = unsubscribeUrl(notice.ref);
    return mail!(notice.email!, digestMail(digestItems(notice.items), url), url);
  }

  /** Sent when one browser took it; what is left of a mixed answer is not worth telling twice. */
  async function sendPush(notice: Notice): Promise<'sent' | 'later' | 'refused'> {
    const message = digestPush(digestItems(notice.items));
    const outcomes = await Promise.all(
      notice.devices.map(async (device) => {
        const outcome = await push(device, message);
        if (outcome === 'gone') store.removeDevice(device.endpoint);
        return outcome;
      }),
    );
    if (outcomes.includes('sent')) return 'sent';
    return outcomes.includes('later') ? 'later' : 'refused';
  }
}
