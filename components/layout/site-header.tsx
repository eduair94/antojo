import { Menu, Search } from 'lucide-react';
import Link from 'next/link';
import { SearchBox } from '@/components/search/search-box';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { SITE } from '@/lib/site';

export const NAV = [
  { href: '/platos', label: 'Platos' },
  { href: '/exoticos', label: 'Exóticos' },
  { href: '/barrios', label: 'Barrios' },
  { href: '/subas', label: 'Subas de precio' },
  { href: '/negocios', label: 'Para negocios' },
];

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
          <ul className="flex items-center gap-1">
            {NAV.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="rounded-md px-3 py-2 text-sm font-medium text-foreground/80 transition-colors hover:bg-muted hover:text-foreground">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-1 lg:hidden">
          <Button variant="ghost" size="icon" asChild className="md:hidden">
            <Link href="/buscar" aria-label="Buscar un plato">
              <Search className="size-5" />
            </Link>
          </Button>
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Abrir menú">
                <Menu className="size-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-72">
              <SheetHeader>
                <SheetTitle className="font-display text-2xl text-primary">{SITE.name}</SheetTitle>
                <SheetDescription>{SITE.tagline}</SheetDescription>
              </SheetHeader>
              <nav aria-label="Principal" className="px-4">
                <ul className="flex flex-col">
                  {NAV.map((item) => (
                    <li key={item.href}>
                      <Link href={item.href} className="block rounded-md px-3 py-3 text-base font-medium hover:bg-muted">
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
