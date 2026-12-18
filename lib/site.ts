export const SITE = {
  name: 'Antojo',
  tagline: 'Dónde comer cada plato en Uruguay, y a qué precio',
  description:
    'Buscá un plato y mirá dónde lo venden cerca tuyo, a qué precio y cuánto cuesta en el resto de la ciudad. Precios reales de las cartas de restaurantes de todo Uruguay, también platos exóticos y poco comunes.',
  url: (process.env.SITE_URL ?? 'https://antojo.cambio-uruguay.com').replace(/\/+$/, ''),
  locale: 'es_UY',
  apiDocs: 'https://menuapi.digitalshopuy.com/docs',
  repo: 'https://github.com/eduair94/antojo',
  /**
   * Google AdSense publisher of cambio-uruguay.com. Antojo is its subdomain, so
   * the approved site and its ads.txt already cover it (public/ads.txt repeats
   * the line). Auto ads follow that site's settings in the AdSense console; the
   * manual units below add fixed places on the busiest pages.
   */
  adsenseClient: 'ca-pub-7038674901615097',
  /** Manual units of that publisher made for Antojo (components/ads/ad-slot.tsx). */
  adSlots: { display: '1304294919', multiplex: '1782486264' },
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

export function absolute(path: string): string {
  return SITE.url + (path.startsWith('/') ? path : `/${path}`);
}
