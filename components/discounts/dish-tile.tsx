import { OfferPhoto } from '@/components/dish/offer-parts';
import { PreviewLink } from '@/components/preview/preview-link';
import { shortDays } from '@/lib/card-offers';
import type { DishPrice } from '@/lib/card-places';
import { rowFavorite } from '@/lib/favorites';
import { price as pesos } from '@/lib/format';
import type { OfferRow } from '@/lib/offer-table';
import { cn } from '@/lib/utils';

/** What the big number needs said: whose card, when it is not the one the place's discount shows, and when it holds. */
function when({ card }: DishPrice, bank: string): string {
  if (!card) return '';
  const { deal, counts } = card;
  return [deal.bank === bank ? null : `con ${deal.bankName}`, !counts && deal.daysKnown ? shortDays(deal.days) : null].filter(Boolean).join(' · ');
}

/**
 * A dish of a place with the price the card makes, and the one without it
 * under it. "Desde" while the visitor has not said which card of the bank is
 * theirs. A tap opens the quick view; without JavaScript, the place. `plain`:
 * one line without the frame of a photo, for a place none of whose dishes has one.
 */
export function DishTile({ row, cost, bank, plain = false }: { row: OfferRow; cost: DishPrice; /** Of the discount the place shows. */ bank: string; plain?: boolean }) {
  const { price, without, card } = cost;
  const note = when(cost, bank);
  return (
    <PreviewLink
      previewId={rowFavorite(row).id}
      href={row.href}
      prefetch={false}
      className={cn(
        'group/dish flex min-w-0 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/60',
        plain ? 'min-h-12 items-center justify-between gap-3 py-1' : 'h-full flex-col',
      )}
    >
      {plain ? null : (
        <span className="block overflow-hidden rounded-lg">
          <OfferPhoto row={row} width={180} className="block aspect-[4/3] w-full transition-transform duration-300 group-hover/dish:scale-[1.03]" />
        </span>
      )}
      <span className={cn('line-clamp-2 text-sm leading-5 text-pretty group-hover/dish:underline', !plain && 'mt-1.5 min-h-10')}>{row.product}</span>
      <span className={cn('tabular block', plain ? 'shrink-0 text-right' : 'mt-auto pt-1')} data-clarity-mask={card ? 'true' : undefined}>
        <span className="block text-base leading-tight font-bold sm:text-lg">
          {card && !card.deal.sure ? <span className="text-xs font-medium">Desde </span> : null}
          {pesos(price)}
        </span>
        <span className={cn('block text-xs text-muted-foreground', !plain && 'min-h-4')}>
          {without != null ? (
            <>
              <span className="sr-only">Sin la tarjeta </span>
              <s>{pesos(without)}</s>
            </>
          ) : null}
          {note ? ` ${note}` : null}
        </span>
      </span>
    </PreviewLink>
  );
}
