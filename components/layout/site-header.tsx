import { Search } from 'lucide-react';
import Link from 'next/link';
import { AddressButton } from '@/components/address/address-button';
import { AccountMenu } from '@/components/auth/account';
import { SearchBox } from '@/components/search/search-box';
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
 * Sticky header: wordmark, search (desktop), delivery address, main navigation, account.
 * On phones a sheet holds the navigation and the account, and the address gets its own row.
 */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4">
        <Wordmark />
        <SearchBox className="hidden min-w-0 flex-1 md:block md:max-w-md lg:max-w-lg" />
        <AddressButton className="hidden shrink md:inline-flex" />
        <nav aria-label="Principal" className="ml-auto hidden lg:block">
          <NavLinks />
        </nav>
        <AccountMenu className="hidden md:inline-flex" />
        <div className="ml-auto flex items-center gap-1 lg:hidden">
          <Button variant="ghost" size="icon" asChild className="md:hidden">
            <Link href="/buscar" aria-label="Buscar un plato">
              <Search className="size-5" />
            </Link>
          </Button>
          <MobileNav />
        </div>
      </div>
      <div className="mx-auto max-w-6xl border-t border-border/60 px-3 md:hidden">
        <AddressButton variant="bar" />
      </div>
    </header>
  );
}
