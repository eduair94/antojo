import { ADMIN_PATH } from './admin/path';
import { SHARED_TOPS_PATH } from './own-tops';
import { WEEKLY_PATH } from './weekly/schema';
import { hasCoordinates } from './tracking-url';

/**
 * Where the site shows no ads. Google takes none on automatic text nobody reviewed
 * before it was published (the weekly note), nor on pages without content of their own
 * (https://support.google.com/publisherpolicies/answer/11112688). Tops written by
 * visitors and the owner's panel carry none either.
 */
const WITHOUT_ADS = [SHARED_TOPS_PATH, ADMIN_PATH, WEEKLY_PATH, '/acerca', '/contacto', '/terminos'];

/** The attribute of `<NoAds />`: a page that decides by its data, such as a place without prices. */
export const NO_ADS_ATTRIBUTE = 'data-no-ads';

/** On <html> while the page in view has no ads (app/globals.css). */
export const AD_FREE_ATTRIBUTE = 'data-ad-free';

// The ad script reads the complete URL and referrer. Unlike analytics, it cannot take a redacted copy.
export const adsAllowed = (pathname: string | null, marked: boolean, href?: string, referrer?: string): boolean =>
  !marked && !hasCoordinates(href) && !hasCoordinates(referrer) && !WITHOUT_ADS.some((path) => pathname === path || pathname?.startsWith(path.endsWith('/') ? path : `${path}/`));
