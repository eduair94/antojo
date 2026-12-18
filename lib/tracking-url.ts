/**
 * The point of a delivery address travels in `/buscar` URLs as `lat`/`lng`
 * (4 decimals, about 11 m). It must never reach a third party: analytics get
 * the URL without it, session recording stops while it is in the URL, and
 * error reports drop it.
 */
const COORDINATE_PARAMS = ['lat', 'lng'] as const;

/** The URL without the visitor's coordinates. Relative URLs and paths keep their form. */
export function withoutCoordinates(url: string): string {
  try {
    const parsed = new URL(url, 'https://x.invalid');
    if (!COORDINATE_PARAMS.some((name) => parsed.searchParams.has(name))) return url;
    for (const name of COORDINATE_PARAMS) parsed.searchParams.delete(name);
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
    return COORDINATE_PARAMS.some((name) => parsed.searchParams.has(name));
  } catch {
    return false;
  }
}
