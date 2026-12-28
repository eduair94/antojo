import 'server-only';
import { FIREBASE_CONFIG } from './firebase-config';
import { parseSharedAddress, parseSharedTop, type SharedTop } from './own-tops';
import { clientNetwork, createRateLimiter } from './rate-limit';

/**
 * Reads the public copy of a shared top from Firestore, as anybody without an
 * account would (firestore.rules decides; no credentials here).
 *
 * The free plan gives the whole project 50,000 reads a day, sign-in lists
 * included, so what visitors and robots can spend here has a ceiling: a top is
 * read at most once a minute however many people open it, and all of them
 * together at most 20 times a minute (28,800 a day). Half of that is for tops
 * known to be real and half for addresses not seen before, so somebody trying
 * made-up addresses cannot stop a real top from being read again, which is how
 * the site learns that it was taken down. Past the ceiling, or when Firestore
 * does not answer, the last answer stands in, for USABLE_MS and no longer.
 */

const FRESH_MS = 60_000;
/** What a top unshared or taken down can outlive it, at worst. */
const USABLE_MS = 5 * 60_000;
/** Addresses that held a top remembered, and apart from them, those that never did. */
const KEPT = 500;
const BUDGET = { known: 10, unseen: 10 };
const PER_VISITOR = 6;
/** Addresses without a top that one visitor may try in ten minutes. */
const MISSES = 10;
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

type Answer = { at: number; top: SharedTop | null };
const tops = new Map<string, Answer>();
const nothing = new Map<string, Answer>();
const reading = new Map<string, Promise<SharedTop | null>>();
const budget = {
  known: createRateLimiter({ limit: BUDGET.known, windowMs: 60_000 }),
  unseen: createRateLimiter({ limit: BUDGET.unseen, windowMs: 60_000 }),
};
const visitors = createRateLimiter({ limit: PER_VISITOR, windowMs: 60_000 });
const misses = createRateLimiter({ limit: MISSES, windowMs: 10 * 60_000 });

function remember(address: string, top: SharedTop | null): void {
  // One that was real stays among them when it is gone: its page keeps saying so during a flood.
  const answers = top || tops.has(address) ? tops : nothing;
  tops.delete(address);
  nothing.delete(address);
  answers.set(address, { at: Date.now(), top });
  if (answers.size > KEPT) answers.delete(answers.keys().next().value!);
}

/** Whether this visit may cost a read. */
function allowed(address: string, visitor: string): boolean {
  if (tops.has(address)) return visitors.take(visitor) && budget.known.take('all');
  return !misses.spent(visitor) && visitors.take(visitor) && budget.unseen.take('all');
}

async function read(address: string, document: string): Promise<SharedTop | null> {
  const response = await fetch(`${DOCUMENTS}/${document}`, { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) });
  // 403: taken down by the site's owner. 404: not shared any more.
  if (response.status === 404 || response.status === 403) return null;
  if (!response.ok) throw new Error(`[tops compartidos] Firestore answered ${response.status}`);
  const { fields } = (await response.json()) as { fields?: Record<string, Value> };
  return parseSharedTop(address, fromFirestore({ mapValue: { fields } }));
}

/** The shared top at an address, or null when there is none. Throws when it could not be read and there is no recent answer. */
export async function readSharedTop(address: string, ip: string): Promise<SharedTop | null> {
  const at = parseSharedAddress(address);
  if (!at) return null;
  const last = tops.get(address) ?? nothing.get(address);
  if (last && Date.now() - last.at < FRESH_MS) return last.top;
  try {
    let request = reading.get(address);
    if (!request) {
      const visitor = clientNetwork(ip);
      if (!allowed(address, visitor)) throw new Error('[tops compartidos] too many reads this minute');
      request = read(address, at.document)
        .then((top) => {
          if (!top) misses.take(visitor);
          remember(address, top);
          return top;
        })
        .finally(() => reading.delete(address));
      reading.set(address, request);
    }
    return await request;
  } catch (error) {
    if (last && Date.now() - last.at < USABLE_MS) return last.top;
    throw error;
  }
}
