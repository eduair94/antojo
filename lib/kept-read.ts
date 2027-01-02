import { within } from './within';

const BUILDING = process.env.NEXT_PHASE === 'phase-production-build';

interface KeptReadOptions<T, N> {
  /** Opens its lines in the journal. */
  name: string;
  read: () => Promise<T>;
  /** What a page gets when nothing has been read yet and it cannot wait longer. */
  none: N;
  /** Past this age the copy still serves, while it is read again. */
  freshMs: number;
  /** The most a page waits for the very first read, unless it says how long it can; `next build` waits for it whole. */
  firstReadMs: number;
}

/**
 * Something big that is read once per process and kept in memory: pages get
 * the copy at once, and a stale one while it is read again. Never throws: a
 * read that fails leaves the copy there was, or `none`, and the next page
 * starts another.
 */
export function keptRead<T, N>({ name, read, none, freshMs, firstReadMs }: KeptReadOptions<T, N>): (waitMs?: number) => Promise<T | N> {
  let kept: { value: T; at: number } | null = null;
  let reading: Promise<T | N> | null = null;
  const refresh = (): Promise<T | N> => {
    reading ??= read()
      .then((value) => {
        kept = { value, at: Date.now() };
        return value;
      })
      .catch((error) => {
        console.error(`[${name}]`, error instanceof Error ? error.message : error);
        return kept ? kept.value : none;
      })
      .finally(() => {
        reading = null;
      });
    return reading;
  };
  return async (waitMs = firstReadMs) => {
    if (kept) {
      if (Date.now() - kept.at > freshMs) void refresh();
      return kept.value;
    }
    return BUILDING ? refresh() : within(waitMs, refresh(), none);
  };
}
