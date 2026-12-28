import 'server-only';
import { generateRequestDetails, generateVAPIDKeys } from 'web-push';
import { SITE } from '../site';
import type { PushMessage } from './digest';
import type { Device } from './store';

/**
 * Web Push: the notice goes to the push service of the visitor's browser
 * (Google, Mozilla, Apple or Microsoft), encrypted for that browser and signed
 * with our key pair, which the server makes once and keeps in the store
 * (lib/follow/server.ts). `web-push` does the encryption; the request is ours, so
 * it has a time limit, follows no redirect and only goes to those services.
 */
export interface VapidKeys {
  publicKey: string;
  privateKey: string;
}

/** `gone`: the browser took the permission away or no longer exists. `later`: nobody took it, for sure. `refused`: it did not leave, or nobody knows. */
export type PushOutcome = 'sent' | 'gone' | 'later' | 'refused';

export const newVapidKeys = (): VapidKeys => generateVAPIDKeys();

/** The push services browsers use. The address comes from the visitor, so anything else is refused: the server must not post wherever it is told. */
const SERVICES = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^([a-z0-9-]+\.)*push\.apple\.com$/, /^([a-z0-9-]+\.)*notify\.windows\.com$/];

/** What a browser's `subscription.toJSON()` holds, checked; null for anything else. */
export function parseDevice(value: unknown): Device | null {
  const { endpoint, keys } = (value ?? {}) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  if (typeof endpoint !== 'string' || endpoint.length > 1_000 || !URL.canParse(endpoint)) return null;
  const { protocol, hostname, port, username } = new URL(endpoint);
  if (protocol !== 'https:' || port || username || !SERVICES.some((service) => service.test(hostname))) return null;
  // An uncompressed P-256 point (65 bytes) and a 16-byte secret.
  const bytes = (key: unknown) => (typeof key === 'string' && /^[\w-]+={0,2}$/.test(key) ? Buffer.from(key, 'base64url').length : 0);
  if (bytes(keys?.p256dh) !== 65 || bytes(keys?.auth) !== 16) return null;
  return { endpoint, p256dh: keys!.p256dh as string, auth: keys!.auth as string };
}

/** fetch works out the length by itself. */
const headersOf = (headers: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(headers).flatMap(([name, value]) => (name === 'Content-Length' ? [] : [[name, String(value)]])));

/** The connection was never made: the only failures without an answer that prove the notice was not taken. */
const NOT_CONNECTED = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'EHOSTUNREACH', 'ENETUNREACH', 'UND_ERR_CONNECT_TIMEOUT']);
const neverConnected = (error: unknown): boolean => error instanceof Error && NOT_CONNECTED.has((error.cause as { code?: string } | undefined)?.code ?? '');

/** A notice nobody received in a day is old news: the push service drops it. */
const TTL_SECONDS = 86_400;

export function pushSender(keys: VapidKeys, send: typeof fetch = fetch): (device: Device, message: PushMessage) => Promise<PushOutcome> {
  return async (device, message) => {
    let request: ReturnType<typeof generateRequestDetails>;
    try {
      request = generateRequestDetails({ endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } }, JSON.stringify(message), {
        vapidDetails: { subject: SITE.url, ...keys },
        TTL: TTL_SECONDS,
        urgency: 'low',
        // One waiting notice per browser: a phone that was off gets the last one, not the pile.
        topic: 'avisos',
      });
    } catch {
      // Keys that are not a point of the curve: no notice can ever be encrypted for it.
      return 'gone';
    }
    try {
      const response = await send(request.endpoint, {
        method: request.method,
        headers: headersOf(request.headers),
        body: new Uint8Array(request.body as Buffer),
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(10_000),
      });
      if (response.ok) return 'sent';
      if (response.status === 404 || response.status === 410) return 'gone';
      // A gateway that lost the answer (502, 504) may have passed the notice on.
      return [429, 500, 503].includes(response.status) ? 'later' : 'refused';
    } catch (error) {
      return neverConnected(error) ? 'later' : 'refused';
    }
  };
}
