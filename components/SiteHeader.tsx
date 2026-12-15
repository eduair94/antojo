import Link from 'next/link';
import { ChevronIcon, PinIcon, Swash } from './icons';
import { SITE } from '@/lib/site';

const NAV = [
  { href: '/platos', label: 'Platos', short: 'Platos' },
  { href: '/barrios', label: 'Barrios', short: 'Barrios' },
  { href: '/subas', label: 'Subas de precio', short: 'Subas' },
  { href: '/negocios', label: 'Para negocios', short: 'Negocios' },
];

const CITIES = [
  { slug: 'montevideo', name: 'Montevideo' },
  { slug: 'ciudad-de-la-costa', name: 'Ciudad de la Costa' },
  { slug: 'punta-del-este', name: 'Punta del Este' },
  { slug: 'maldonado', name: 'Maldonado' },
  { slug: 'las-piedras', name: 'Las Piedras' },
  { slug: 'salto', name: 'Salto' },
  { slug: 'paysandu', name: 'Paysandú' },
];

export function SiteHeader({ city = 'Montevideo' }: { city?: string }) {
  return (
    <header className="beam">
      <div className="beam__inner">
        <Link href="/" className="wordmark" aria-label={`${SITE.name}, inicio`}>
          <span className="wordmark__text">{SITE.name}</span>
          <Swash className="wordmark__swash" />
        </Link>
        <nav className="beam__nav" aria-label="Principal">
          <ul>
            {NAV.map((item) => (
              <li key={item.href}>
                <Link href={item.href} aria-label={item.label}>
                  <span className="beam__long">{item.label}</span>
                  <span className="beam__short">{item.short}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <details className="city-menu">
          <summary>
            <PinIcon size={16} />
            <span>{city}</span>
            <ChevronIcon size={16} />
          </summary>
          <ul>
            {CITIES.map((item) => (
              <li key={item.slug}>
                <Link href={`/ciudad/${item.slug}`}>{item.name}</Link>
              </li>
            ))}
            <li>
              <Link href="/barrios">Todas las ciudades y barrios</Link>
            </li>
          </ul>
        </details>
      </div>
    </header>
  );
}
