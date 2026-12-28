import { SITE } from './site';

/** A browser posting from one of this site's own pages (the Origin header is always sent on a POST). */
export function sameOrigin(headers: Headers): boolean {
  const origin = headers.get('origin');
  if (!origin) return false;
  let host: string;
  try {
    host = new URL(origin).host;
  } catch {
    return false;
  }
  const allowed = [headers.get('x-forwarded-host'), headers.get('host'), new URL(SITE.url).host].filter(Boolean);
  return allowed.includes(host);
}
