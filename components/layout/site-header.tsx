import { Search } from 'lucide-react';
import Link from 'next/link';
import { AddressButton } from '@/components/address/address-button';
import { AccountMenu } from '@/components/auth/account';
import { FavoritesLink } from '@/components/favorites/favorites-link';
import { HeaderSearch } from '@/components/search/header-search';
import { Button } from '@/components/ui/button';
import { SITE } from '@/lib/site';
import { MobileNav } from './mobile-nav';
import { NavLinks } from './nav-links';

export function Wordmark() {
  return (
    <Link href="/" className="font-display text-3xl leading-none text-primary" aria-label={`${SITE.name}, inicio`}>
      {SITE.name}
    </Link>
  );
}

/**
 * Sticky header, laid out like the delivery apps: wordmark, a wide dish
 * search, delivery address, account and favorites on the first row; the site's sections
 * on a slim second row on large screens.
 *
 * On phones the sticky part is one row (wordmark, favorites, search, menu) that leaves
 * while the page scrolls down (`data-site-chrome`, see scroll-chrome.tsx). The
 * address is a row of the page right under it, so it scrolls away, and the
 * menu sheet holds it with the navigation and the account.
 * Its height per breakpoint is `--header-h` in globals.css (sticky bars below it).
 */
export function SiteHeader() {
  return (
    <>
      <header data-site-chrome="top" className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 md:h-16 lg:gap-5">
          <Wordmark />
          <HeaderSearch className="hidden min-w-0 flex-1 md:block lg:max-w-2xl" />
          <AddressButton className="hidden shrink md:inline-flex lg:ml-auto" />
          <AccountMenu className="hidden md:inline-flex" />
          <div className="ml-auto flex items-center gap-1 md:ml-0">
            <FavoritesLink />
            <Button variant="ghost" size="icon" asChild className="md:hidden">
              <Link href="/buscar" aria-label="Buscar un plato">
                <Search className="size-5" />
              </Link>
            </Button>
            <div className="lg:hidden">
              <MobileNav />
            </div>
          </div>
        </div>
        <nav aria-label="Principal" className="mx-auto hidden h-11 max-w-6xl items-center px-2 lg:flex">
          <NavLinks />
        </nav>
      </header>
      <div className="border-b border-border/60 md:hidden">
        <div className="mx-auto max-w-6xl px-3">
          <AddressButton variant="bar" />
        </div>
      </div>
    </>
  );
}
