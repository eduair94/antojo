'use client';

import type { ReactNode } from 'react';
import type { CardDeal } from '@/lib/card-offers';
import { cardPrice, cardPriceNote, cardPriceSource, type PriceLine } from '@/lib/card-price';
import { perUnit, price } from '@/lib/format';
import { lowestPrice } from '@/lib/own-price';
import { cn } from '@/lib/utils';
import { useMyCards } from './cards-store';

/**
 * The price block of a row drawn on the server (`children`), with the
 * visitor's cards: what they pay today in its place, the price without the
 * card struck beside it, or a line under it for a discount of another day.
 * `lead`: only where the list is ordered with the cards too; elsewhere a
 * lower number in the middle would look out of order, so it is always the line under it.
 */
export function PriceWithCards({
  line,
  deals,
  units,
  lead = false,
  best = false,
  children,
}: {
  line: PriceLine;
  deals: readonly CardDeal[];
  units?: number | null;
  lead?: boolean;
  best?: boolean;
  children: ReactNode;
}) {
  const card = cardPrice(line, deals, useMyCards());
  if (!card) return children;
  if (!card.counts || !lead) {
    return (
      <>
        {children}
        <span data-clarity-mask="true" className="tabular block max-w-36 text-xs text-muted-foreground view-cards:order-2 view-cards:w-full view-cards:max-w-none">
          {cardPriceNote(card)}
        </span>
      </>
    );
  }
  const each = perUnit({ units, price: card.price });
  return (
    <>
      <span className="tabular block text-xs text-muted-foreground view-cards:order-1">
        <span className="sr-only">Sin la tarjeta </span>
        <s>{price(lowestPrice(line))}</s>
      </span>
      <span className={cn('tabular text-lg font-bold sm:text-xl', best ? 'text-ember' : 'text-foreground')}>{price(card.price)}</span>
      <span data-clarity-mask="true" className="block max-w-36 text-xs font-semibold text-primary view-cards:order-2 view-cards:max-w-none">
        {cardPriceSource(card)}
      </span>
      {each ? <span className="tabular block text-xs text-muted-foreground view-cards:order-2">{each}</span> : null}
    </>
  );
}
