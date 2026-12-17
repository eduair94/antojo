import { Check } from 'lucide-react';
import Link from 'next/link';
import { DeliveryPill } from '@/components/address/delivery-pill';
import { QUICK_MAX_PRICES, searchHref, type SearchState } from '@/lib/search';
import { pillClass } from './pill';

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
  // Dish discovery first: finding unusual dishes is what the site is for.
  const pills: Pill[] = [
    { label: 'Exóticos', href: searchHref(state, { rareza: state.rareza ? undefined : '2' }), active: Boolean(state.rareza) },
    ...QUICK_MAX_PRICES.map((max) => ({ label: `Hasta $${max}`, href: searchHref(state, { max: state.max === max ? undefined : max }), active: state.max === max })),
    { label: 'Con descuento', href: searchHref(state, { oferta: !state.oferta }), active: state.oferta },
    { label: 'Con foto', href: searchHref(state, { foto: !state.foto }), active: state.foto },
    { label: 'Pedido directo', href: searchHref(state, { directo: !state.directo }), active: state.directo },
  ];
  // Not `pill-row`: this row starts after the Filtros button, so it only bleeds to the right edge.
  return (
    <ul aria-label="Filtros rápidos" className="no-scrollbar -mr-4 flex snap-x gap-2 overflow-x-auto overflow-y-hidden overscroll-x-contain pr-4 pb-1 sm:mr-0 sm:flex-wrap sm:pr-0">
      <li className="shrink-0 snap-start">
        <DeliveryPill state={state} />
      </li>
      {pills.map((pill) => (
        <li key={pill.label} className="shrink-0 snap-start">
          <Link href={pill.href} aria-pressed={pill.active} scroll={false} className={pillClass(pill.active)}>
            {pill.active ? <Check className="size-4" aria-hidden="true" /> : null}
            {pill.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
