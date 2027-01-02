'use client';

import { CreditCard } from 'lucide-react';
import { useMyCards } from '@/components/cards/cards-store';
import { cardLabel, type CardSummary } from '@/lib/card-offers';
import { cardPrice, cardPriceWords, type PriceLine } from '@/lib/card-price';
import { myLabel } from '@/lib/my-cards';
import { cn } from '@/lib/utils';

/**
 * "Hasta 25 % con Santander" in the meta row of a card or a list; once the
 * visitor chose their cards, only what those get there. Nothing when the price
 * of the `line` already says it, except in a phone's list: there the price
 * column has no room for the words (PRICE_NOTE hides them) and a list that
 * gives `lead` (is the big number the price with the card?) gets them here.
 * Spans only: some cards are buttons. `small` for the rows at 12 px.
 */
export function CardBadge({ summary, line, lead, small = false }: { summary: CardSummary; line?: PriceLine; lead?: boolean; small?: boolean }) {
  const ids = useMyCards();
  const mine = ids.size > 0;
  const card = mine && line ? cardPrice(line, summary, ids) : null;
  if (card && lead === undefined) return null;
  const label = card ? cardPriceWords(card, lead) : mine ? myLabel(summary, ids) : cardLabel(summary);
  if (!label) return null;
  return (
    <span
      className={cn('items-center font-medium text-foreground', small ? 'gap-1' : 'gap-1.5', card ? 'hidden view-list:max-sm:flex' : 'flex')}
      data-clarity-mask={mine ? 'true' : undefined}
    >
      <CreditCard className={cn('shrink-0', small ? 'size-3.5' : 'size-4')} aria-hidden="true" />
      {label}
    </span>
  );
}
