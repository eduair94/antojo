/** Main navigation, shared by the header, the phone menu and the bottom bar. */
export const NAV = [
  { href: '/platos', label: 'Platos' },
  { href: '/bebidas', label: 'Bebidas' },
  { href: '/restaurantes', label: 'Restaurantes' },
  { href: '/descuentos-con-tarjeta', label: 'Descuentos' },
  { href: '/tops', label: 'Tops' },
  { href: '/videos', label: 'Videos' },
  { href: '/novedades', label: 'Novedades' },
  { href: '/mapa', label: 'Mapa' },
  { href: '/exoticos', label: 'Exóticos' },
  { href: '/barrios', label: 'Barrios' },
  { href: '/subas', label: 'Subas de precio' },
  { href: '/negocios', label: 'Para negocios' },
] as const;

/** A link is current on its own page and on the pages below it. */
export function isCurrent(pathname: string, href: string): boolean {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
}
