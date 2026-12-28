import 'server-only';
import { FIREBASE_CONFIG } from './firebase-config';
import { parseSharedAddress, parseSharedTop, type SharedTop } from './own-tops';
import { createRateLimiter } from './rate-limit';

/**
 * Reads the public copy of a shared top from Firestore, as anybody without an
 * account would (firestore.rules decides; no credentials here).
 *
 * The free plan gives the whole project 50,000 reads a day, sign-in lists
 * included, so what visitors and robots can spend here has a ceiling: a top is
 * read at most once a minute however many people open it, all of them together
 * at most BUDGET times a minute (28,800 a day), and one visitor who tries
 * address after address at most PER_VISITOR. Past that, or when Firestore does
 * not answer, the last good answer stands in.
 */

const FRESH_MS = 60_000;
/** An answer this old still beats an error page. */
const USABLE_MS = 86_400_000;
const KEPT = 500;
const BUDGET = 20;
const PER_VISITOR = 6;
const TIMEOUT_MS = 4000;

const HOST = process.env.FIRESTORE_EMULATOR_HOST ? `http://${process.env.FIRESTORE_EMULATOR_HOST}` : 'https://firestore.googleapis.com';
const DOCUMENTS = `${HOST}/v1/projects/${FIREBASE_CONFIG.projectId}/databases/(default)/documents/antojo_shared_tops`;

type Value = {
  stringValue?: string;
  integerValue?: string;
  booleanValue?: boolean;
  timestampValue?: string;
  arrayValue?: { values?: Value[] };
  mapValue?: { fields?: Record<string, Value> };
};

/** A value of Firestore's REST API as plain data. */
export function fromFirestore(value: Value): unknown {
  if (value.mapValue) return Object.fromEntries(Object.entries(value.mapValue.fields ?? {}).map(([key, field]) => [key, fromFirestore(field)]));
  if (value.arrayValue) return (value.arrayValue.values ?? []).map(fromFirestore);
  if (value.integerValue !== undefined) return Number(value.integerValue);
  return value.stringValue ?? value.timestampValue ?? value.booleanValue ?? null;
}

const kept = new Map<string, { at: number; top: SharedTop | null }>();
const reading = new Map<string, Promise<SharedTop | null>>();
const budget = createRateLimiter({ limit: BUDGET, windowMs: 60_000 });
const visitors = createRateLimiter({ limit: PER_VISITOR, windowMs: 60_000 });

async function read(address: string, document: string, visitor: string): Promise<SharedTop | null> {
  if (!visitors.take(visitor) || !budget.take('all')) throw new Error('[tops compartidos] too many reads this minute');
  const response = await fetch(`${DOCUMENTS}/${document}`, { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) });
  // 403: taken down by the site's owner. 404: not shared any more.
  if (response.status === 404 || response.status === 403) return null;
  if (!response.ok) throw new Error(`[tops compartidos] Firestore answered ${response.status}`);
  const { fields } = (await response.json()) as { fields?: Record<string, Value> };
  return parseSharedTop(address, fromFirestore({ mapValue: { fields } }));
}

/** The shared top at an address, or null when there is none. Throws when it could not be read and was never read before. */
export async function readSharedTop(address: string, visitor: string): Promise<SharedTop | null> {
  const at = parseSharedAddress(address);
  if (!at) return null;
  const last = kept.get(address);
  if (last && Date.now() - last.at < FRESH_MS) return last.top;
  let request = reading.get(address);
  if (!request) {
    request = read(address, at.document, visitor).finally(() => reading.delete(address));
    reading.set(address, request);
  }
  try {
    const top = await request;
    kept.delete(address);
    kept.set(address, { at: Date.now(), top });
    if (kept.size > KEPT) kept.delete(kept.keys().next().value!);
    return top;
  } catch (error) {
    if (last && Date.now() - last.at < USABLE_MS) return last.top;
    throw error;
  }
}
