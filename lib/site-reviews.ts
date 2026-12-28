import 'server-only';
import { USER_AGENT, SITE_HOST } from './site';
import { parseSiteReviews, type SiteReviews } from './trustpilot';

/**
 * The owner's Trustpilot reader. It answers without a key to the servers of the fleet, box13 among them;
 * anywhere else (this PC, GitHub's runners) it says 401 and the section stays out.
 */
const READER = process.env.TRUSTPILOT_READER_URL ?? 'https://trustpilot.digitalshopuy.com';
const SIX_HOURS = 6 * 60 * 60;

/** The last page read by this process, for when the reader does not answer. */
let last: SiteReviews | null = null;

/**
 * This site's page on Trustpilot, or null while it has none (404): the section then does not show, because its
 * links would lead to an error. It appears by itself once the domain is registered there. Never throws and never
 * holds the page: reviews are not worth a slow home.
 */
export async function siteReviews(): Promise<SiteReviews | null> {
  try {
    const response = await fetch(`${READER}/trustpilot/feedbacks/filtered?domain=${encodeURIComponent(SITE_HOST)}`, {
      headers: { 'User-Agent': USER_AGENT },
      next: { revalidate: SIX_HOURS, tags: ['trustpilot'] },
      signal: AbortSignal.timeout(5000),
    });
    if (response.status === 404) return (last = null);
    if (response.ok) last = parseSiteReviews(await response.json()) ?? last;
  } catch {
    // A timeout or a broken answer: what was read before still holds.
  }
  return last;
}
