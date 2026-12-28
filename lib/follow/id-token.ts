import 'server-only';
import { createPublicKey, verify, type JsonWebKey, type KeyObject } from 'node:crypto';
import { FIREBASE_CONFIG } from '../firebase-config';

/**
 * Who is asking: checks the Firebase ID token of a signed-in visitor with
 * Google's public keys, as Firebase documents for servers without its admin
 * library. No secret and no service account: the keys are public, and only
 * Google can sign with them.
 * https://firebase.google.com/docs/auth/admin/verify-id-tokens#verify_id_tokens_using_a_third-party_jwt_library
 */
export interface Caller {
  uid: string;
  /** Only when the account proved it owns it (Google, or a link opened in that mailbox); in lower case. */
  email: string | null;
}

export type VerifyToken = (token: string) => Promise<Caller | null>;

const KEYS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
/** Clocks differ a little. */
const LEEWAY_SECONDS = 60;
const MAX_TOKEN = 8_192;

export interface KeySet {
  keys: Map<string, KeyObject>;
  /** Milliseconds since the epoch. */
  until: number;
}

/** Google's current keys, for as long as its answer says they hold. */
export async function googleKeys(now = Date.now()): Promise<KeySet> {
  const response = await fetch(KEYS_URL, { signal: AbortSignal.timeout(10_000), cache: 'no-store' });
  if (!response.ok) throw new Error(`Google's keys answered ${response.status}`);
  const { keys } = (await response.json()) as { keys: (JsonWebKey & { kid?: string })[] };
  const seconds = Number(/max-age=(\d+)/.exec(response.headers.get('cache-control') ?? '')?.[1] ?? 3600);
  return { keys: new Map(keys.flatMap((key) => (key.kid ? [[key.kid, createPublicKey({ key, format: 'jwk' })] as const] : []))), until: now + seconds * 1000 };
}

function part(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(Buffer.from(text, 'base64url').toString('utf8'));
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Null for a token that proves nothing; throws only when Google's keys could not be read. */
export function tokenVerifier({
  loadKeys = googleKeys,
  now = Date.now,
  project = FIREBASE_CONFIG.projectId,
  unsigned = false,
}: {
  loadKeys?: () => Promise<KeySet>;
  now?: () => number;
  project?: string;
  /** The Firebase emulator signs nothing. Development only: see `verifierFromEnv`. */
  unsigned?: boolean;
} = {}): VerifyToken {
  let cached: Promise<KeySet> | null = null;
  const keySet = async (): Promise<KeySet> => {
    const current = await (cached ??= loadKeys()).catch((error) => {
      cached = null;
      throw error;
    });
    if (current.until > now()) return current;
    cached = null;
    return (cached = loadKeys());
  };

  return async (token) => {
    if (token.length > MAX_TOKEN) return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, claims] = [part(parts[0]), part(parts[1])];
    if (!header || !claims) return null;
    if (!unsigned) {
      // Named here, never taken from the token: "none" and shared-secret algorithms are the classic way in.
      if (header.alg !== 'RS256' || typeof header.kid !== 'string') return null;
      const key = (await keySet()).keys.get(header.kid);
      if (!key || !verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), key, Buffer.from(parts[2], 'base64url'))) return null;
    }
    const seconds = now() / 1000;
    const { aud, iss, sub, exp, iat, auth_time: signedInAt, email, email_verified: verified } = claims;
    if (aud !== project || iss !== `https://securetoken.google.com/${project}`) return null;
    if (typeof sub !== 'string' || !sub || sub.length > 128) return null;
    if (typeof exp !== 'number' || exp <= seconds - LEEWAY_SECONDS) return null;
    if (typeof iat !== 'number' || iat > seconds + LEEWAY_SECONDS) return null;
    if (typeof signedInAt !== 'number' || signedInAt > seconds + LEEWAY_SECONDS) return null;
    return { uid: sub, email: verified === true && typeof email === 'string' && email.length <= 254 ? email.toLowerCase() : null };
  };
}

/** The verifier of this process. A production build never takes an unsigned token, whatever the environment says. */
export function verifierFromEnv(env: Record<string, string | undefined>): VerifyToken {
  return tokenVerifier({ unsigned: env.NODE_ENV === 'development' && Boolean(env.NEXT_PUBLIC_FIREBASE_EMULATORS) });
}
