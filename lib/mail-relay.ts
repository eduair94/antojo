import 'server-only';
import type { SendMailOptions } from 'nodemailer';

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

export async function sendThroughRelay({ host, port }: Relay, message: SendMailOptions): Promise<void> {
  const { createTransport } = await import('nodemailer');
  const transport = createTransport({
    host,
    port,
    secure: false,
    // The relay's certificate is the panel's self-signed one; the hop never leaves the machine.
    ignoreTLS: true,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  await transport.sendMail(message);
}
