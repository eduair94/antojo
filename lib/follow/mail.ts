import 'server-only';
import { sendThroughRelay, type Relay } from '../mail-relay';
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

/**
 * Whether a failed email can be sent again. Only when the relay surely did not
 * take it: it never answered, or it said "not now" (4xx). A connection cut
 * after the message was handed over may have delivered it, and twice is worse
 * than never.
 */
export function mailFailure({ command, responseCode }: SendError): Exclude<MailOutcome, 'sent'> {
  if (responseCode) return responseCode < 500 ? 'later' : 'refused';
  return command === 'CONN' ? 'later' : 'refused';
}

export function followMailer(relay: Relay, from: string): (to: string, mail: DigestMail, unsubscribeUrl: string) => Promise<MailOutcome> {
  return async (to, mail, unsubscribeUrl) => {
    try {
      await sendThroughRelay(relay, {
        from: { name: SITE.name, address: from },
        // As an object: nothing in the address is read as a second recipient.
        to: { name: '', address: to },
        ...mail,
        headers: { ...unsubscribeHeaders(unsubscribeUrl), 'Auto-Submitted': 'auto-generated' },
      });
      return 'sent';
    } catch (error) {
      const outcome = mailFailure(error as SendError);
      // Codes only: the relay's words may quote the address.
      const { code, command, responseCode } = error as SendError;
      console.error(`[avisos] an email did not leave (${[code, command, responseCode].filter(Boolean).join(' ') || 'unknown'}): ${outcome}`);
      return outcome;
    }
  };
}
