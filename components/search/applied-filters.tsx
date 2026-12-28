import { X } from 'lucide-react';
import Link from 'next/link';

/** The filters in use, one chip each: a tap takes it off. Links, so they work without JavaScript. */
export function AppliedFilters({ filters }: { filters: readonly { key: string; label: string; removeHref: string }[] }) {
  if (filters.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Filtros aplicados">
      {filters.map((filter) => (
        <li key={`${filter.key}-${filter.label}`}>
          <Link
            href={filter.removeHref}
            scroll={false}
            // 32 px to the eye, 40 px to the finger.
            className="relative inline-flex h-8 items-center gap-1 rounded-full bg-secondary px-3 text-sm font-medium text-secondary-foreground after:absolute after:inset-x-0 after:-inset-y-1 hover:bg-secondary/80 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {filter.label}
            <X className="size-3.5" aria-hidden="true" />
            <span className="sr-only">(quitar filtro)</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
