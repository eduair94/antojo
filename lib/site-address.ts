/**
 * Every address the site has answered at, and where each one sends its visitors.
 * Pure, tested in tests/site-address.test.ts; next.config.ts builds its redirects
 * from it. How to move the site: deploy/box13/README.md, "Change of address".
 */

/** The canonical address: canonical tags, sitemap, share cards. SITE_URL (production.env) says the same. */
export const SITE_ADDRESS = 'https://antojate.uy';

/** Hosts from the oldest to the newest; the ones that only ever redirect go before the address they stand for. */
export const SITE_HOSTS = ['antojo.digitalshopuy.com', 'antojo.cambio-uruguay.com', 'www.antojate.uy', 'antojate.uy'] as const;

/**
 * What every host answers by itself: `/api` and the search box's suggestions, because
 * the scripts of a tab opened before a move cannot follow a redirect to another origin
 * (nor can the deploy's health check), and `/.well-known`, because the MCP Registry reads the proof of
 * `com.cambio-uruguay.antojo` at the host of that name.
 */
const EVERY_PATH_BUT_SHARED = '/:path((?!api/|_next/|\\.well-known/|sugerencias\\.json$).*)';

export interface HostRedirect {
  source: string;
  has: { type: 'host'; value: string }[];
  destination: string;
  permanent: boolean;
}

/**
 * One redirect per host that is not the canonical one. Only an older host redirects
 * for good: browsers keep a permanent redirect, so a newer one that pointed back here
 * for good before the move would send its visitors round in circles after it.
 */
export function hostRedirects(siteUrl: string): HostRedirect[] {
  const { host, origin } = new URL(siteUrl);
  const hosts: readonly string[] = SITE_HOSTS;
  const current = hosts.indexOf(host);
  // A preview or a local build is none of these: it redirects nobody.
  if (current < 0) return [];
  return hosts
    .filter((other) => other !== host)
    .map((other) => ({
      source: EVERY_PATH_BUT_SHARED,
      has: [{ type: 'host', value: other }],
      destination: `${origin}/:path`,
      permanent: hosts.indexOf(other) < current,
    }));
}
