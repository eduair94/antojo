import { Search } from 'lucide-react';
import Link from 'next/link';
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

/** Sticky header: wordmark, search (desktop), main navigation; a sheet holds the navigation on phones. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4">
        <Wordmark />
        <SearchBox className="hidden flex-1 md:block md:max-w-md lg:max-w-lg" />
        <nav aria-label="Principal" className="ml-auto hidden lg:block">
          <NavLinks />
        </nav>
        <div className="ml-auto flex items-center gap-1 lg:hidden">
          <Button variant="ghost" size="icon" asChild className="md:hidden">
            <Link href="/buscar" aria-label="Buscar un plato">
              <Search className="size-5" />
            </Link>
          </Button>
          <MobileNav />
        </div>
      </div>
    </header>
  );
}
