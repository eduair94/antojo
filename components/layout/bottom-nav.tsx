'use client';

import { Home, MapPinned, Search, UtensilsCrossed, Store } from 'lucide-react';
import * as m from 'motion/react-m';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { isCurrent } from './nav';

const TABS = [
  { href: '/', label: 'Inicio', icon: Home },
  { href: '/buscar', label: 'Buscar', icon: Search },
  { href: '/platos', label: 'Platos', icon: UtensilsCrossed },
  { href: '/restaurantes', label: 'Lugares', icon: Store },
  // Exóticos stays in the menu sheet; the map is the one-thumb way to find a dish nearby.
  { href: '/mapa', label: 'Mapa', icon: MapPinned },
] as const;

/**
 * Tab bar on phones, like the delivery apps: the main sections one thumb away. Hidden from md up.
 * It leaves with the header while the page scrolls down (`data-site-chrome`, see scroll-chrome.tsx).
 */
export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Secciones"
      data-site-chrome="bottom"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5">
        {TABS.map(({ href, label, icon: Icon }) => {
          const current = isCurrent(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={current ? 'page' : undefined}
                className={cn(
                  'relative flex h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                  current ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {current ? (
                  <m.span
                    layoutId="bottom-nav-current"
                    className="absolute inset-x-5 top-0 h-0.5 rounded-full bg-ember"
                    transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                  />
                ) : null}
                <Icon className="size-5" aria-hidden="true" />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
