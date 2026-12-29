import Link from 'next/link';
import { cn } from '@/lib/utils';
import { CollapsibleRow } from './collapsible-row';

export interface Chip {
  href: string;
  label: string;
  /** Small secondary text after the label (a count, a price). */
  meta?: string;
  /** The page is too thin to be indexed: people may open it, crawlers are asked not to spend their visit on it. */
  thin?: boolean;
}

/**
 * Wrapping row of pill links: barrios, categories, cuisines. 40 px tall for
 * touch. A long list that stands above the content folds to `rows` lines.
 */
export function ChipList({ items, className, label, rows }: { items: Chip[]; className?: string } & ({ label?: string; rows?: undefined } | { label: string; rows: number })) {
  const chips = items.map((item) => (
    <li key={item.href}>
      <Link
        href={item.href}
        rel={item.thin ? 'nofollow' : undefined}
        className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-card px-4 text-sm font-medium transition-colors hover:border-primary/40 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        {item.label}
        {item.meta ? <span className="tabular text-xs font-normal text-muted-foreground">{item.meta}</span> : null}
      </Link>
    </li>
  ));
  if (rows) {
    return (
      <CollapsibleRow label={label} rows={rows} className={className}>
        {chips}
      </CollapsibleRow>
    );
  }
  return (
    <ul className={cn('flex flex-wrap gap-2', className)} aria-label={label}>
      {chips}
    </ul>
  );
}
