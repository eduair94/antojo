import Link from 'next/link';
import { FeedbackEntries } from '@/components/feedback/feedback-entries';
import { CARD_PLACES_PATH } from '@/lib/card-places';
import { DIET_PAGES, DIET_PAGE_SLUGS, dietPath } from '@/lib/diet-pages';
import { FOLLOWS_PATH } from '@/lib/follow/ids';
import { OPEN_PATH } from '@/lib/open-kinds';
import { CATEGORIES } from '@/lib/taxonomy/schema';
import { SITE } from '@/lib/site';
import { SiteFamily } from './site-family';
import { StarOnGithub } from './star-on-github';

const FOOTER_CATEGORIES = ['milanesas', 'chivitos', 'pizzas', 'empanadas', 'pastas', 'hamburguesas', 'sushi', 'carnes-y-parrilla', 'postres'] as const;

export function SiteFooter() {
  return (
    <footer className="mt-4 border-t border-border bg-primary text-primary-foreground sm:mt-16">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr]">
        <div className="space-y-3 text-sm text-primary-foreground/85">
          <p className="font-display text-3xl text-primary-foreground">{SITE.name}</p>
          <p>
            Precios tomados de las cartas que los restaurantes publican para delivery. Cada precio muestra cuándo lo vimos; puede haber cambiado desde entonces. Las imágenes
            pintadas de los platos son ilustrativas; las fotos de productos son las que publica cada local. Los platos se agrupan y se clasifican con ayuda de IA.
          </p>
          <p>{SITE.name} es un directorio independiente: no vende comida ni toma pedidos.</p>
          <p>
            <a href={SITE.instagram} target="_blank" rel="me noopener noreferrer" className="font-semibold text-primary-foreground underline-offset-4 hover:underline">
              Seguinos en Instagram: @antojate_uy
            </a>
          </p>
          <StarOnGithub />
        </div>
        <nav aria-label="Platos por categoría">
          <p className="mb-2 font-semibold">Platos</p>
          <ul className="space-y-1.5 text-sm">
            {FOOTER_CATEGORIES.map((slug) => (
              <li key={slug}>
                <Link href={`/categoria/${slug}`} className="text-primary-foreground/85 underline-offset-4 hover:text-primary-foreground hover:underline">
                  {CATEGORIES[slug]}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Más">
          <p className="mb-2 font-semibold">Más</p>
          <ul className="space-y-1.5 text-sm">
            {[
              { href: '/novedades', label: 'Novedades de la semana' },
              { href: '/tops', label: 'Tops de comida según la gente' },
              { href: '/videos', label: 'Videos de influencers' },
              { href: OPEN_PATH, label: 'Restaurantes abiertos ahora' },
              { href: CARD_PLACES_PATH, label: 'Descuentos con tarjeta' },
              { href: '/cadenas', label: 'Cadenas: precios y locales' },
              { href: '/exoticos', label: 'Platos exóticos y poco comunes' },
              ...DIET_PAGE_SLUGS.map((diet) => ({ href: dietPath(diet), label: DIET_PAGES[diet].title })),
              { href: FOLLOWS_PATH, label: 'Avisos de precios y platos nuevos' },
              { href: '/barrios', label: 'Barrios y ciudades' },
              { href: '/subas', label: 'Subas de precio' },
              { href: '/analiticas', label: 'Datos y tendencias' },
              { href: '/negocios', label: 'Para negocios' },
              { href: '/desarrolladores', label: 'API, MCP y skill para IA' },
              { href: '/acerca', label: 'Quiénes somos' },
              { href: '/contacto', label: 'Contacto' },
              { href: '/terminos', label: 'Términos de uso' },
              { href: '/privacidad', label: 'Privacidad y anuncios' },
            ].map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="text-primary-foreground/85 underline-offset-4 hover:text-primary-foreground hover:underline">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <FeedbackEntries source="footer" tone="footer" />
      </div>
      <SiteFamily place="footer" />
    </footer>
  );
}
