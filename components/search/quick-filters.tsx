import { Check } from 'lucide-react';
import Link from 'next/link';
import { DeliveryPill } from '@/components/address/delivery-pill';
import { CollapsibleRow } from '@/components/layout/collapsible-row';
import { QUICK_MAX_PRICES, searchHref, toggled, type SearchState } from '@/lib/search';
import { DIET_SLUGS, DIETS } from '@/lib/taxonomy/schema';
import { pillClass } from './pill';

interface Pill {
  label: string;
  href: string;
  active: boolean;
}

/**
 * One-tap filters above the results, as the delivery apps show them: a row
 * that wraps and folds to one line (never scrolls sideways). Each pill is a link that toggles one
 * parameter, so they work without JavaScript and keep every other filter.
 */
export function QuickFilters({ state }: { state: SearchState }) {
  // Dish discovery first: finding unusual dishes is what the site is for.
  const pills: Pill[] = [
    { label: 'Exóticos', href: searchHref(state, { rareza: state.rareza ? undefined : '2' }), active: Boolean(state.rareza) },
    ...DIET_SLUGS.map((diet) => ({ label: DIETS[diet], href: searchHref(state, { dieta: toggled(state.dieta, diet) }), active: state.dieta.includes(diet) })),
    ...QUICK_MAX_PRICES.map((max) => ({ label: `Hasta $${max}`, href: searchHref(state, { max: state.max === max ? undefined : max }), active: state.max === max })),
    { label: 'Con descuento', href: searchHref(state, { oferta: !state.oferta }), active: state.oferta },
    { label: 'Con foto', href: searchHref(state, { foto: !state.foto }), active: state.foto },
    { label: 'Con delivery', href: searchHref(state, { entrega: !state.entrega }), active: state.entrega },
    { label: 'Pedido directo', href: searchHref(state, { directo: !state.directo }), active: state.directo },
  ];
  return (
    <CollapsibleRow label="Filtros rápidos">
      <li>
        <DeliveryPill state={state} />
      </li>
      {pills.map((pill) => (
        <li key={pill.label}>
          <Link href={pill.href} aria-pressed={pill.active} scroll={false} className={pillClass(pill.active)}>
            {pill.active ? <Check className="size-4" aria-hidden="true" /> : null}
            {pill.label}
          </Link>
        </li>
      ))}
    </CollapsibleRow>
  );
}
