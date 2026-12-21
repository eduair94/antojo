/**
 * The error page reloads itself once after a short wait. A cached page whose
 * catalog read failed is never stored (lib/keep-last-good.ts), so a page that
 * had no render yet answers 500 while the catalog is down; most outages last
 * seconds, and a second try a few seconds later usually gets the real page
 * without the visitor doing anything.
 *
 * Once per page per minute: if the retry fails too, the page stays with its
 * "Probar de nuevo" button instead of reloading in a loop.
 */

/** How long the error page waits before trying again. */
export const AUTO_RETRY_DELAY_MS = 3_000;
/** A page that already retried within this window does not retry again. */
export const AUTO_RETRY_WINDOW_MS = 60_000;

const KEY_PREFIX = 'antojo:reintento:';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/**
 * Whether the error page of `page` (path and query) should reload by itself,
 * and if so, notes the attempt. Storage that cannot be read or written means
 * no automatic retry: without the note there is no guard against a loop.
 */
export function claimAutoRetry(storage: Store | null | undefined, page: string, now: number): boolean {
  if (!storage) return false;
  try {
    const last = Number(storage.getItem(KEY_PREFIX + page));
    if (Number.isFinite(last) && last > 0 && now - last < AUTO_RETRY_WINDOW_MS) return false;
    storage.setItem(KEY_PREFIX + page, String(now));
    return true;
  } catch {
    return false;
  }
}
