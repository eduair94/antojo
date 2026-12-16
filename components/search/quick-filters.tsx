import { Check } from 'lucide-react';
import Link from 'next/link';
import { QUICK_MAX_PRICES, searchHref, type SearchState } from '@/lib/search';
import { cn } from '@/lib/utils';

interface Pill {
  label: string;
  href: string;
  active: boolean;
}

/**
 * One-tap filters above the results, as the delivery apps show them: a row
 * that scrolls sideways on phones. Each pill is a link that toggles one
 * parameter, so they work without JavaScript and keep every other filter.
 */
export function QuickFilters({ state }: { state: SearchState }) {
  const pills: Pill[] = [
    { label: 'Con descuento', href: searchHref(state, { oferta: !state.oferta }), active: state.oferta },
    { label: 'Con foto', href: searchHref(state, { foto: !state.foto }), active: state.foto },
    ...QUICK_MAX_PRICES.map((max) => ({ label: `Hasta $${max}`, href: searchHref(state, { max: state.max === max ? undefined : max }), active: state.max === max })),
    { label: 'Exóticos', href: searchHref(state, { rareza: state.rareza ? undefined : '2' }), active: Boolean(state.rareza) },
  ];
  // Not `pill-row`: this row starts after the Filtros button, so it only bleeds to the right edge.
  return (
    <ul aria-label="Filtros rápidos" className="no-scrollbar -mr-4 flex snap-x gap-2 overflow-x-auto pr-4 pb-1 sm:mr-0 sm:flex-wrap sm:pr-0">
      {pills.map((pill) => (
        <li key={pill.label} className="shrink-0 snap-start">
          <Link
            href={pill.href}
            aria-pressed={pill.active}
            scroll={false}
            className={cn(
              'inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
              pill.active ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card hover:border-primary/40 hover:bg-muted',
            )}
          >
            {pill.active ? <Check className="size-4" aria-hidden="true" /> : null}
            {pill.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
