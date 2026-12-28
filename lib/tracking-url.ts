/**
 * The point of a delivery address travels in `/buscar` URLs as `lat`/`lng`
 * (4 decimals, about 11 m). It must never reach a third party: analytics get
 * the URL without it, session recording stops while it is in the URL, and
 * error reports drop it. The code of a sign-in link (`oobCode`) is treated the
 * same: /ingresar takes it out of the URL at once (lib/sign-in.ts), this is
 * the second lock.
 */
/** `lat`/`lng` (and `oobCode`), also when a copied link HTML-escaped the separator (`&amp;lat=` parses as `amp;lat`). */
const COORDINATE_NAME = /(^|;)(lat|lng|oobCode)$/;

function isCoordinate(name: string): boolean {
  return COORDINATE_NAME.test(name);
}

function coordinateNames(params: URLSearchParams): string[] {
  return [...new Set([...params.keys()].filter(isCoordinate))];
}

/** The URL without the visitor's coordinates. Relative URLs and paths keep their form. */
export function withoutCoordinates(url: string): string {
  try {
    const parsed = new URL(url, 'https://x.invalid');
    const names = coordinateNames(parsed.searchParams);
    if (names.length === 0) return url;
    for (const name of names) parsed.searchParams.delete(name);
    if (parsed.origin === 'https://x.invalid') return parsed.pathname + parsed.search + parsed.hash;
    return parsed.toString();
  } catch {
    return url;
  }
}

/** Whether the URL carries the visitor's coordinates. */
export function hasCoordinates(url: string | URL | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(String(url), 'https://x.invalid');
    return coordinateNames(parsed.searchParams).length > 0;
  } catch {
    return false;
  }
}

/**
 * The page fields GA4 stamps on every event, coordinates removed. gtag would
 * otherwise read them from `document.location` / `document.referrer` for its
 * own events (user_engagement, scroll, click) and for ours. The referrer stays
 * the document's, as gtag sends it, so traffic sources do not change.
 */
export function pageFields(href: string, referrer: string): { page_location: string; page_referrer?: string } {
  return { page_location: withoutCoordinates(href), ...(referrer ? { page_referrer: withoutCoordinates(referrer) } : {}) };
}

/**
 * Inline browser script (ES5) that pins GA4's page fields without coordinates
 * before the tag's `config` runs: gtag sends its own page_view on load (GA4's
 * enhanced measurement "page loads" cannot be turned off) with whatever URL it
 * has then. Same rule as pageFields; `gtag` must already be defined.
 */
export function gaPageFieldsScript(): string {
  return (
    `(function(){var re=${COORDINATE_NAME};` +
    'function clean(h){try{var u=new URL(h),k=[];u.searchParams.forEach(function(v,n){if(re.test(n))k.push(n)});' +
    'if(!k.length)return h;k.forEach(function(n){u.searchParams.delete(n)});return u.toString()}catch(e){return h}}' +
    "var f={page_location:clean(location.href)};if(document.referrer)f.page_referrer=clean(document.referrer);gtag('set',f)})();"
  );
}

/** Pages that keep their own state (filters, the point) in the URL as the visitor works: rewriting it is not a new page. */
const STATE_IN_URL = new Set(['/mapa']);

/** Whether moving from one URL to the next is a new page view (paths, or path?query, relative or absolute). */
export function countsAsPageView(previous: string, next: string): boolean {
  const before = new URL(previous, 'https://x');
  const after = new URL(next, 'https://x');
  if (before.pathname !== after.pathname) return true;
  return !STATE_IN_URL.has(after.pathname) && before.search !== after.search;
}
