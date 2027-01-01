import { CreditCard } from 'lucide-react';
import { cardLabel, type CardSummary } from '@/lib/card-discounts';
import { cn } from '@/lib/utils';

/** "Hasta 25 % con Santander" in the meta row of a card or a list. Spans only: some cards are buttons. `small` for the rows at 12 px. */
export function CardBadge({ summary, small = false }: { summary: CardSummary; small?: boolean }) {
  return (
    <span className={cn('flex items-center font-medium text-foreground', small ? 'gap-1' : 'gap-1.5')}>
      <CreditCard className={cn('shrink-0', small ? 'size-3.5' : 'size-4')} aria-hidden="true" />
      {cardLabel(summary)}
    </span>
  );
}
