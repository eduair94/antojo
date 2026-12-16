import Link from 'next/link';
import { cn } from '@/lib/utils';

export interface Chip {
  href: string;
  label: string;
  /** Small secondary text after the label (a count, a price). */
  meta?: string;
}

/** Wrapping row of pill links: barrios, categories, cuisines. 40 px tall for touch. */
export function ChipList({ items, className, label }: { items: Chip[]; className?: string; label?: string }) {
  return (
    <ul className={cn('flex flex-wrap gap-2', className)} aria-label={label}>
      {items.map((item) => (
        <li key={item.href}>
          <Link
            href={item.href}
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-card px-4 text-sm font-medium transition-colors hover:border-primary/40 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {item.label}
            {item.meta ? <span className="tabular text-xs font-normal text-muted-foreground">{item.meta}</span> : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}
