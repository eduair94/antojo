import { Check } from 'lucide-react';
import Link from 'next/link';
import { CardsPill } from '@/components/cards/cards-pill';
import { DeliveryPill } from '@/components/address/delivery-pill';
import { CollapsibleRow } from '@/components/layout/collapsible-row';
import { QUICK_MAX_PRICES, searchHref, tapDiet, type SearchState } from '@/lib/search';
import { APTO_LABEL, dietChoices } from '@/lib/diet-pages';
import { DIETS } from '@/lib/taxonomy/schema';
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
  // With a diet chosen the diets come first, so the one to add to it is in view on a phone and not behind the "+N".
  const byDiet = state.dieta.length > 0;
  const diets = dietChoices(state.dieta).flatMap((diet): Pill[] => {
    const active = state.dieta.includes(diet);
    return [
      { label: DIETS[diet], href: searchHref(state, { ...tapDiet(state, diet) }), active },
      ...(diet === 'sin-tacc' && active ? [{ label: APTO_LABEL, href: searchHref(state, { apto: !state.apto }), active: state.apto }] : []),
    ];
  });
  const pills: Pill[] = [
    { label: 'Exóticos', href: searchHref(state, { rareza: state.rareza ? undefined : '2' }), active: Boolean(state.rareza) },
    ...(byDiet ? [] : diets),
    ...QUICK_MAX_PRICES.map((max) => ({ label: `Hasta $${max}`, href: searchHref(state, { max: state.max === max ? undefined : max }), active: state.max === max })),
    { label: 'Con descuento', href: searchHref(state, { oferta: !state.oferta }), active: state.oferta },
    { label: 'Con foto', href: searchHref(state, { foto: !state.foto }), active: state.foto },
    { label: 'Con delivery', href: searchHref(state, { entrega: !state.entrega }), active: state.entrega },
    { label: 'Pedido directo', href: searchHref(state, { directo: !state.directo }), active: state.directo },
  ];
  const item = (pill: Pill) => (
    <li key={pill.label}>
      <Link href={pill.href} aria-pressed={pill.active} scroll={false} className={pillClass(pill.active)}>
        {pill.active ? <Check className="size-4" aria-hidden="true" /> : null}
        {pill.label}
      </Link>
    </li>
  );
  return (
    <CollapsibleRow label="Filtros rápidos">
      {byDiet ? diets.map(item) : null}
      <li>
        <DeliveryPill state={state} />
      </li>
      <li>
        <CardsPill state={state} />
      </li>
      {pills.map(item)}
    </CollapsibleRow>
  );
}
