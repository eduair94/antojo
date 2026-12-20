import Link from 'next/link';
import { Button } from '@/components/ui/button';

/**
 * Previous / next links with "Página N de M" between them. Renders nothing for a single page.
 * `anchor` is the id of the list's heading: the next page opens at the list, not at the top of the page
 * (the search box, filters and dish cards above it would push the results out of sight on every page).
 */
export function Pager({ page, pages, prevHref, nextHref, anchor }: { page: number; pages: number; prevHref: string; nextHref: string; anchor?: string }) {
  if (pages <= 1) return null;
  const at = (href: string) => (anchor ? `${href}#${anchor}` : href);
  return (
    <nav className="mt-6 flex items-center justify-between gap-4" aria-label="Páginas">
      {page > 1 ? (
        <Button variant="outline" asChild>
          <Link href={at(prevHref)} rel="prev">
            Anteriores
          </Link>
        </Button>
      ) : (
        <span />
      )}
      <span className="tabular text-sm text-muted-foreground">
        Página {page} de {pages}
      </span>
      {page < pages ? (
        <Button variant="outline" asChild>
          <Link href={at(nextHref)} rel="next">
            Siguientes
          </Link>
        </Button>
      ) : (
        <span />
      )}
    </nav>
  );
}
