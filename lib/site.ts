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
   * the line). Auto ads follow that site's settings in the AdSense console.
   */
  adsenseClient: 'ca-pub-7038674901615097',
} as const;

export function absolute(path: string): string {
  return SITE.url + (path.startsWith('/') ? path : `/${path}`);
}
