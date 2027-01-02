import { ADMIN_PATH } from './admin/path';
import { CARD_PLACES_PATH } from './card-places-path';
import { FOLLOWS_PATH } from './follow/ids';
import { looksLikeAddress, STREET_AND_NUMBER } from './typed-address';

/**
 * The point of a delivery address travels in `/buscar` URLs as `lat`/`lng`
 * (4 decimals, about 11 m). It must never reach a third party: analytics get
 * the URL without it, session recording stops while it is in the URL, and
 * error reports drop it. The code of a sign-in link (`oobCode`) is treated the
 * same: /ingresar takes it out of the URL at once (lib/sign-in.ts), this is
 * the second lock. So is the street typed in the address search (`direccion`,
 * app/api/direcciones), which an error report would keep in its breadcrumbs,
 * and a street and number typed where a dish goes (`q`, `texto`).
 */
/** `lat`/`lng` (and `oobCode`, `direccion`), also when a copied link HTML-escaped the separator (`&amp;lat=` parses as `amp;lat`). */
const COORDINATE_NAME = /(^|;)(lat|lng|oobCode|direccion)$/;

/** Boxes for a dish or a place where some visitors write their address. */
const TYPED_NAME = /(^|;)(q|texto)$/;

function coordinateNames(params: URLSearchParams): string[] {
  const names = [...params].filter(([name, value]) => COORDINATE_NAME.test(name) || (TYPED_NAME.test(name) && looksLikeAddress(value))).map(([name]) => name);
  return [...new Set(names)];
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

/** Tops shared by visitors: their title is text of a stranger, and their address opens them. Same start as SHARED_TOPS_PATH (lib/own-tops.ts). */
const SHARED_TOP = /^(https?:\/\/[^/]+\/tops\/compartido)\/.*/;
export const SHARED_TOP_TITLE = 'Top compartido';

export function isSharedTop(href: string): boolean {
  return SHARED_TOP.test(href);
}

/** Pages session recording stays away from: the visitor's point in the URL, a stranger's text, what an account follows (names in labels and links, which masking does not cover), which cards somebody has (the bank they tap and the places left say it, masked or not), or the owner's panel. */
export function isUnrecorded(url: string | URL | null | undefined): boolean {
  if (!url) return false;
  try {
    const { href, pathname } = new URL(String(url), 'https://x.invalid');
    return hasCoordinates(url) || isSharedTop(href) || [FOLLOWS_PATH, CARD_PLACES_PATH, ADMIN_PATH].includes(pathname);
  } catch {
    return false;
  }
}

const measured = (href: string) => withoutCoordinates(href).replace(SHARED_TOP, '$1');

/**
 * The page fields GA4 stamps on every event, coordinates removed. gtag would
 * otherwise read them from `document.location` / `document.referrer` for its
 * own events (user_engagement, scroll, click) and for ours. The referrer stays
 * the document's, as gtag sends it, so traffic sources do not change.
 */
export function pageFields(href: string, referrer: string): { page_location: string; page_referrer?: string; page_title?: string } {
  return {
    page_location: measured(href),
    ...(referrer ? { page_referrer: measured(referrer) } : {}),
    ...(isSharedTop(href) ? { page_title: SHARED_TOP_TITLE } : {}),
  };
}

/**
 * Inline browser script (ES5) that pins GA4's page fields without coordinates
 * before the tag's `config` runs: gtag sends its own page_view on load (GA4's
 * enhanced measurement "page loads" cannot be turned off) with whatever URL it
 * has then, and a shared top's address and title. Same rule as pageFields;
 * `gtag` must already be defined.
 */
export function gaPageFieldsScript(): string {
  return (
    `(function(){var re=${COORDINATE_NAME},box=${TYPED_NAME},street=${STREET_AND_NUMBER},top=${SHARED_TOP};` +
    'function clean(h){try{var u=new URL(h),k=[];u.searchParams.forEach(function(v,n){if(re.test(n)||(box.test(n)&&street.test(v)))k.push(n)});' +
    "if(k.length){k.forEach(function(n){u.searchParams.delete(n)});h=u.toString()}}catch(e){}return h.replace(top,'$1')}" +
    `var f={page_location:clean(location.href)};if(document.referrer)f.page_referrer=clean(document.referrer);if(top.test(location.href))f.page_title='${SHARED_TOP_TITLE}';gtag('set',f)})();`
  );
}

/**
 * The title GA4 gets with a page change. Leaving a shared top the browser's
 * title may still be that top's, so the path stands in for it.
 */
export function pageTitle(href: string, previous: string, title: string): string {
  if (isSharedTop(href)) return SHARED_TOP_TITLE;
  return isSharedTop(previous) ? new URL(href).pathname : title;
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
