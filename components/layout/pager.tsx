import Link from 'next/link';
import { Button } from '@/components/ui/button';

/** Previous / next links with "Página N de M" between them. Renders nothing for a single page. */
export function Pager({ page, pages, prevHref, nextHref }: { page: number; pages: number; prevHref: string; nextHref: string }) {
  if (pages <= 1) return null;
  return (
    <nav className="mt-6 flex items-center justify-between gap-4" aria-label="Páginas">
      {page > 1 ? (
        <Button variant="outline" asChild>
          <Link href={prevHref} rel="prev">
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
          <Link href={nextHref} rel="next">
            Siguientes
          </Link>
        </Button>
      ) : (
        <span />
      )}
    </nav>
  );
}
