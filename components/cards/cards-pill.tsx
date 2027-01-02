'use client';

import { Check, CreditCard } from 'lucide-react';
import Link from 'next/link';
import { useNavigation } from '@/components/layout/navigation-progress';
import { pillClass } from '@/components/search/pill';
import { searchHref, type SearchState } from '@/lib/search';
import { useMyCards } from './cards-store';
import { openCards } from './open';

/** Quick filter: only places where the visitor's cards have a discount. Without cards it asks which ones first. */
export function CardsPill({ state }: { state: SearchState }) {
  const any = useMyCards().size > 0;
  const { navigate } = useNavigation();
  const active = state.tarjeta;

  if (any || active) {
    return (
      <Link href={searchHref(state, { tarjeta: !active })} aria-pressed={active} scroll={false} className={pillClass(active)}>
        {active ? <Check className="size-4" aria-hidden="true" /> : <CreditCard className="size-4 text-primary" aria-hidden="true" />}
        {any ? 'Con mis tarjetas' : 'Descuento con tarjeta'}
      </Link>
    );
  }
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={() => openCards({ source: 'pill', onDone: () => navigate(searchHref(state, { tarjeta: true }), { scroll: false }) })}
      className={pillClass(false)}
    >
      <CreditCard className="size-4 text-primary" aria-hidden="true" />
      Con mis tarjetas
    </button>
  );
}
