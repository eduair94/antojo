import 'server-only';
import type { SendMailOptions, Transporter } from 'nodemailer';

/**
 * Mail through the box's own relay: box13's 127.0.0.1:2525 is a tunnel to
 * Postfix on 104, which signs and delivers (SPF of the sender's domain lists
 * it). Plain SMTP without login, so only a loopback host is accepted.
 */
export interface Relay {
  host: string;
  port: number;
}

const LOOPBACK = new Set(['127.0.0.1', '::1', 'localhost']);

/** The relay of the environment (deploy/box13/production.env), or null when there is none, or it is not a loopback address. */
export function relayFromEnv(env: Record<string, string | undefined>): Relay | null {
  const host = env.FEEDBACK_SMTP_HOST?.trim();
  const port = Number(env.FEEDBACK_SMTP_PORT ?? 25);
  if (!host || !Number.isInteger(port) || port <= 0) return null;
  if (LOOPBACK.has(host)) return { host, port };
  console.warn(`[mail] FEEDBACK_SMTP_HOST ${host} is not a loopback address: mail is off (the relay is used without login)`);
  return null;
}

async function transportTo({ host, port }: Relay): Promise<Transporter> {
  const { createTransport } = await import('nodemailer');
  return createTransport({
    host,
    port,
    secure: false,
    // The relay's certificate is the panel's self-signed one; the hop never leaves the machine.
    ignoreTLS: true,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
}

/**
 * What a failed send means. `later`: the relay said "not now" (4xx), so it surely
 * did not take the message and it may be sent again. `refused`: it said no.
 * `lost`: it may have failed after the relay took the message, and nodemailer
 * reports that with the same code as a relay that never answered: sending it
 * again could deliver it twice.
 */
export type SendFailure = 'later' | 'refused' | 'lost';

export function sendFailure(error: unknown): SendFailure {
  const { responseCode = 0 } = error as { responseCode?: number };
  return !responseCode ? 'lost' : responseCode < 500 ? 'later' : 'refused';
}

export async function sendThroughRelay(relay: Relay, message: SendMailOptions): Promise<void> {
  await (await transportTo(relay)).sendMail(message);
}

/** Greets the relay and leaves; throws when it is not there. */
export async function greetRelay(relay: Relay): Promise<void> {
  await (await transportTo(relay)).verify();
}
