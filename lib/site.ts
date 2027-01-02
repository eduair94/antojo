import { SITE_ADDRESS } from './site-address';

export const SITE = {
  name: 'Antojo',
  /** Other names people type for it; Google may show or match them (WebSite.alternateName). */
  alternateNames: ['Antojate', 'antojate.uy'],
  tagline: 'Dónde comer cada plato en Uruguay, y a qué precio',
  description: 'Buscá un plato y mirá dónde lo venden cerca tuyo y a qué precio, con las cartas de restaurantes de todo Uruguay, también las de platos poco comunes.',
  url: (process.env.SITE_URL ?? SITE_ADDRESS).replace(/\/+$/, ''),
  locale: 'es_UY',
  apiDocs: 'https://menuapi.digitalshopuy.com/docs',
  repo: 'https://github.com/eduair94/antojo',
  /** Who makes the site and answers for it, and where to write (Cloudflare Email Routing takes it to the owner's inbox). */
  owner: 'Eduardo Airaudo',
  email: 'admin@antojate.uy',
  /** The site's own Instagram; @antojatetops, the first one, was lost on 2026-12-27. */
  instagram: 'https://www.instagram.com/antojate_uy/',
  /**
   * Google AdSense publisher, shared with cambio-uruguay.com. antojate.uy is a site
   * of its own in that account, with its own approval and Auto ads settings, proved
   * by public/ads.txt; the manual units below add fixed places on the busiest pages.
   */
  adsenseClient: 'ca-pub-7038674901615097',
  /** Manual units of that publisher made for Antojo (components/ads/ad-slot.tsx). */
  adSlots: { display: '1304294919', multiplex: '1782486264' },
} as const;

/**
 * "Uruguay a la vista": the four sites of the same author. The repositories of Cambio Uruguay, Con la tuya
 * (gastos-gub-uy) and Trama keep the same list, with the same names and order: a change here goes there too.
 * The one without an address is this site.
 */
export const FAMILY = {
  name: 'Uruguay a la vista',
  /** The page that presents the four; it lives only in Cambio Uruguay. */
  page: 'https://cambio-uruguay.com/proyectos',
  sites: [
    { name: 'Cambio Uruguay', href: 'https://cambio-uruguay.com/' },
    { name: 'Con la tuya', href: 'https://conlatuya.checkleaked.cc/' },
    { name: 'Trama', href: 'https://tramasalud.uy/' },
    { name: 'Antojo', href: null },
  ],
} as const;

/**
 * Measurement ids. They are public (they ship in every page), so they live
 * here instead of in environment variables. Only production sends data:
 * previews and local builds stay out of the reports (see `TRACKING_ENABLED`).
 */
export const TRACKING = {
  /** GA4 property "Antojo" (properties/570901392), web stream "Antojo web". */
  gaId: 'G-SD9BT54H6E',
  /** Microsoft Clarity project "Antojo". */
  clarityId: 'zus8dq3vz3',
  /** Sentry project eduardo-vn/antojo. */
  sentryDsn: 'https://cfbea32fe778549f6dd5048fdfbad952@o565953.ingest.us.sentry.io/4512620350537728',
} as const;

/** True on the production deployment only (next.config inlines NEXT_PUBLIC_DEPLOY_ENV for the browser and the server). */
export const TRACKING_ENABLED = process.env.NEXT_PUBLIC_DEPLOY_ENV === 'production';

/** The address as people read it, without the protocol: "antojate.uy". */
export const SITE_HOST = new URL(SITE.url).host;

/** How the site names itself to the public services it asks (OpenStreetMap wants to know who calls). */
export const USER_AGENT = `Antojo/1.0 (+${SITE.url})`;

export function absolute(path: string): string {
  return SITE.url + (path.startsWith('/') ? path : `/${path}`);
}
