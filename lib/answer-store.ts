import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { gunzip, gzip } from 'node:zlib';

/**
 * The last good answer to each catalog request, on disk, for when the catalog
 * is slow or does not answer. Next's own cache cannot do this job: every deploy starts
 * with an empty one, so an outage of minutes answered 500 on each page nobody
 * had opened since (163 a day on box13, 2026-12-23).
 *
 * One gzipped JSON file per request in CATALOG_STORE_DIR, outside the releases
 * so it survives deploys. The name is a hash of the request. Off when the
 * variable is not set (development, CI).
 */

const HOUR = 3_600_000;
/** Older than this, a price is not worth showing as current: menus are read again weekly. */
export const MAX_AGE_MS = 7 * 24 * HOUR;
/** An answer stored less than this ago is not written again, nor asked again (lib/catalog.ts). */
export const REWRITE_AFTER_MS = 6 * HOUR;
/** An answer weighs 4-5 KB gzipped on average (9,141 measured, 2026-12-24), so about 90,000 of them. */
const MAX_BYTES = 400 * 1024 * 1024;
const PRUNE_EVERY_MS = 12 * HOUR;
/** Files looked at or deleted at once while pruning. */
const PRUNE_BATCH = 64;

const zip = promisify(gzip);
const unzip = promisify(gunzip);

export interface StoredAnswer<T> {
  body: T;
  ageMs: number;
}

export interface AnswerStore {
  /** Stores an answer unless a recent one is there. Never rejects: the page already has its data. */
  keep(request: string, body: unknown, options?: { always?: boolean }): Promise<void>;
  /** How old the stored answer is, without opening it, or null when there is none younger than MAX_AGE_MS. */
  age(request: string): Promise<number | null>;
  /** The stored answer, or null when there is none younger than MAX_AGE_MS. */
  recall<T>(request: string): Promise<StoredAnswer<T> | null>;
  /** Deletes answers past MAX_AGE_MS, then the oldest ones until the rest fits in `maxBytes`. */
  prune(): Promise<void>;
}

async function inBatches<T>(items: readonly T[], work: (item: T) => Promise<void>): Promise<void> {
  for (let start = 0; start < items.length; start += PRUNE_BATCH) await Promise.all(items.slice(start, start + PRUNE_BATCH).map(work));
}

export function answerStore(dir: string, { maxBytes = MAX_BYTES, now = Date.now }: { maxBytes?: number; now?: () => number } = {}): AnswerStore {
  const root = join(/* turbopackIgnore: true */ dir);
  let prunedAt = 0;
  let warned = false;

  const fileOf = (request: string) => {
    const hash = createHash('sha256').update(request).digest('hex');
    return join(/* turbopackIgnore: true */ root, hash.slice(0, 2), `${hash.slice(2)}.json.gz`);
  };
  const ageOf = async (file: string) => now() - (await stat(file)).mtimeMs;

  async function prune(): Promise<void> {
    const files: { path: string; bytes: number; writtenAt: number }[] = [];
    const names = await readdir(root, { recursive: true }).catch(() => []);
    await inBatches(names, async (name) => {
      const path = join(/* turbopackIgnore: true */ root, name);
      const info = await stat(path).catch(() => null);
      if (info?.isFile()) files.push({ path, bytes: info.size, writtenAt: info.mtimeMs });
    });
    files.sort((a, b) => b.writtenAt - a.writtenAt);
    let kept = 0;
    const extra = files.filter(({ bytes, writtenAt }) => now() - writtenAt > MAX_AGE_MS || (kept += bytes) > maxBytes);
    await inBatches(extra, ({ path }) => rm(path, { force: true }));
  }

  return {
    async keep(request, body, { always = false } = {}) {
      // Read now: the caller may change the object while the disk works.
      const text = JSON.stringify(body);
      try {
        const file = fileOf(request);
        const age = await ageOf(file).catch(() => Infinity);
        if (age < REWRITE_AFTER_MS && !always) return;
        await mkdir(dirname(file), { recursive: true, mode: 0o700 });
        // Written aside and renamed, so nobody reads half a file.
        const draft = `${file}.${randomBytes(4).toString('hex')}.tmp`;
        await writeFile(draft, await zip(text), { mode: 0o600 });
        await rename(draft, file);
        if (now() - prunedAt > PRUNE_EVERY_MS) {
          prunedAt = now();
          await prune();
        }
      } catch (error) {
        if (!warned) console.warn('[catalog] answers are not being stored:', error instanceof Error ? error.message : error);
        warned = true;
      }
    },
    async age(request) {
      const ageMs = await ageOf(fileOf(request)).catch(() => Infinity);
      return ageMs > MAX_AGE_MS ? null : ageMs;
    },
    async recall<T>(request: string) {
      try {
        const file = fileOf(request);
        const ageMs = await ageOf(file);
        if (ageMs > MAX_AGE_MS) return null;
        return { body: JSON.parse((await unzip(await readFile(file))).toString('utf8')) as T, ageMs };
      } catch {
        return null;
      }
    },
    prune,
  };
}

let shared: AnswerStore | null | undefined;

/** The store of this process (CATALOG_STORE_DIR), or null when it is off. */
export function sharedAnswerStore(): AnswerStore | null {
  if (shared === undefined) {
    const dir = process.env.CATALOG_STORE_DIR?.trim();
    shared = dir ? answerStore(dir) : null;
  }
  return shared;
}

/** Whether a request may be stored: one with a visitor's coordinates never is (a place's own point is, see `placesAround` in lib/catalog.ts). */
export function storable(url: URL): boolean {
  return !url.searchParams.has('lat') && !url.searchParams.has('lng');
}
