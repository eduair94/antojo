import Link from 'next/link';
import { topPath, type Placing } from '@/lib/tops';
import { TierBadge } from './tier-badge';

/** The rankings a place is in, on its own page. The last tier is not a distinction: it stays out. */
export function PlacingLinks({ placings }: { placings: readonly Placing[] }) {
  const shown = placings.filter(({ entry }) => entry.tier !== 'C');
  if (shown.length === 0) return null;
  return (
    <ul aria-label="En los tops de la gente" className="flex flex-wrap gap-2 pt-1">
      {shown.map(({ top, entry, position }) => (
        <li key={top.slug}>
          <Link
            href={topPath(top, entry)}
            className="inline-flex min-h-10 items-center gap-2 rounded-full border border-border bg-background py-1 pr-4 pl-1.5 text-sm font-medium transition-colors hover:border-primary/40 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <TierBadge tier={entry.tier} className="size-7 rounded-full text-sm" />
            <span className="tabular">
              N.º {position} en {top.name.toLowerCase()}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
