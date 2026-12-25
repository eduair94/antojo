import 'server-only';
import { unstable_cache } from 'next/cache';

/** Seconds a cached page that is missing something stays up. */
const SOON = 60;

/**
 * Makes the cached page being rendered expire in a minute instead of its usual
 * half hour. A cached read lowers the page's `revalidate` to its own, and this
 * is one that reads nothing.
 */
export const renderAgainSoon = unstable_cache(async () => true, ['render-again-soon'], { revalidate: SOON });
