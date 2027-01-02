'use client';

import { CreditCard } from 'lucide-react';
import { useMyCards } from '@/components/cards/cards-store';
import { cardLabel, type CardSummary } from '@/lib/card-offers';
import { cardPrice, type PriceLine } from '@/lib/card-price';
import { myLabel } from '@/lib/my-cards';
import { cn } from '@/lib/utils';

/**
 * "Hasta 25 % con Santander" in the meta row of a card or a list; once the
 * visitor chose their cards, only what those get there. Nothing when the price
 * of the `line` already says it. Spans only: some cards are buttons. `small` for the rows at 12 px.
 */
export function CardBadge({ summary, line, small = false }: { summary: CardSummary; line?: PriceLine; small?: boolean }) {
  const ids = useMyCards();
  const mine = ids.size > 0;
  if (mine && line && cardPrice(line, summary.deals, ids)) return null;
  const label = mine ? myLabel(summary.deals, ids) : cardLabel(summary);
  if (!label) return null;
  return (
    <span className={cn('flex items-center font-medium text-foreground', small ? 'gap-1' : 'gap-1.5')} data-clarity-mask={mine ? 'true' : undefined}>
      <CreditCard className={cn('shrink-0', small ? 'size-3.5' : 'size-4')} aria-hidden="true" />
      {label}
    </span>
  );
}
