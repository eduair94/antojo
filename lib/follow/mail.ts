import 'server-only';
import { greetRelay, sendThroughRelay, type Relay } from '../mail-relay';
import { SITE } from '../site';
import type { DigestMail } from './digest';
import type { MailOutcome } from './job';
import { unsubscribeHeaders } from './unsubscribe';

/** What nodemailer says of a failed send. */
interface SendError {
  code?: string;
  command?: string;
  responseCode?: number;
}

/** After the relay answered, the next email goes straight to it for this long. */
const HEARD_MS = 10_000;

/**
 * Sends one email. It may be sent again (`later`) only when the relay surely did
 * not take it: it was not there when greeted, or it said "not now" (4xx). Any
 * other failure may have come after it took the message, and nodemailer reports
 * those with the same code as a relay that never answered; twice is worse than
 * never. The greeting before keeps a relay that is down from costing each person
 * their news: at most the one email that was on its way is lost.
 */
export function followMailer(relay: Relay, from: string, now = Date.now): (to: string, mail: DigestMail, unsubscribeUrl: string) => Promise<MailOutcome> {
  let heard = -Infinity;
  const failed = (error: unknown, outcome: MailOutcome): MailOutcome => {
    heard = -Infinity;
    // Codes only: the relay's words may quote the address.
    const { code, command, responseCode } = error as SendError;
    console.error(`[avisos] an email did not leave (${[code, command, responseCode].filter(Boolean).join(' ') || 'unknown'}): ${outcome}`);
    return outcome;
  };
  return async (to, mail, unsubscribeUrl) => {
    if (now() - heard > HEARD_MS) {
      try {
        await greetRelay(relay);
      } catch (error) {
        return failed(error, 'later');
      }
    }
    try {
      await sendThroughRelay(relay, {
        from: { name: SITE.name, address: from },
        // As an object: nothing in the address is read as a second recipient.
        to: { name: '', address: to },
        ...mail,
        headers: { ...unsubscribeHeaders(unsubscribeUrl), 'Auto-Submitted': 'auto-generated' },
      });
      heard = now();
      return 'sent';
    } catch (error) {
      const { responseCode = 0 } = error as SendError;
      return failed(error, responseCode >= 400 && responseCode < 500 ? 'later' : 'refused');
    }
  };
}
