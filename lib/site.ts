export const SITE = {
  name: 'Antojo',
  tagline: 'Dónde comer cada plato en Uruguay, y a qué precio',
  description:
    'Buscá un plato y mirá dónde lo venden cerca tuyo, a qué precio y cuánto cuesta en el resto de la ciudad. Precios reales de las cartas de restaurantes de todo Uruguay, también platos exóticos y poco comunes.',
  url: (process.env.SITE_URL ?? 'https://antojo.cambio-uruguay.com').replace(/\/+$/, ''),
  locale: 'es_UY',
  apiDocs: 'https://menuapi.digitalshopuy.com/docs',
  repo: 'https://github.com/eduair94/antojo',
} as const;

export function absolute(path: string): string {
  return SITE.url + (path.startsWith('/') ? path : `/${path}`);
}
