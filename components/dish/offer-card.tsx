import { FavoriteButton } from '@/components/favorites/favorite-button';
import { RatingResult } from '@/components/ratings/rating-result';
import { rowFavorite } from '@/lib/favorites';
import { seen } from '@/lib/format';
import type { OfferRow } from '@/lib/offer-table';
import { cn } from '@/lib/utils';
import { OfferMeta, OfferPhoto, OfferPrice, OfferTwoPrices, PhotoNote } from './offer-parts';

/**
 * One line of a dish's list. In the cards view (the default): the photo
 * across the card's whole width, the place as the title, the line and its
 * price under it, and where it is. In the list view (`view-list:`, the
 * site-wide switch of `lib/view-mode.ts`) the same markup becomes a row: a
 * square photo on the left, the text beside it. Cards of one row are the same
 * height: the text takes the free space and the "precio visto" line sits at
 * the bottom, and a card without a photo keeps the photo's height wherever
 * cards sit side by side (from md). The whole card is one button
 * that opens the quick view (the place's page is one tap further, from there).
 */
export function OfferCard({ row, rank, best, place, onOpen }: { row: OfferRow; rank: number; best: boolean; place: string | null; onOpen: (element: HTMLElement) => void }) {
  const favorite = rowFavorite(row);
  return (
    <article className={cn('relative flex w-full min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xs', best && 'border-gilt bg-gilt/10')}>
      <button
        type="button"
        data-preview-id={favorite.id}
        onClick={(event) => onOpen(event.currentTarget)}
        aria-haspopup="dialog"
        className="flex w-full flex-1 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:ring-inset view-list:items-center view-list:gap-4 view-list:p-3 view-list:sm:p-4 view-cards:flex-col"
      >
        <span className="relative block view-list:size-24 view-list:shrink-0 view-list:overflow-hidden view-list:rounded-xl view-list:sm:size-28">
          <OfferPhoto
            row={row}
            width={420}
            className={cn('block w-full view-list:aspect-square view-list:h-full', row.image ? 'aspect-[16/10]' : 'aspect-[16/7] view-cards:md:aspect-[16/10]')}
          />
          <span
            className={cn(
              'tabular absolute top-3 left-3 flex h-8 min-w-8 items-center justify-center rounded-full px-2.5 text-sm font-semibold shadow-sm view-list:top-1.5 view-list:left-1.5 view-list:h-7 view-list:min-w-7 view-list:px-2 view-list:text-xs',
              best ? 'bg-ember text-ember-foreground' : 'bg-card text-foreground',
            )}
          >
            <span className="sr-only">Puesto </span>
            {rank}
            {/* A list row has no room on the photo for the words: the gilt card and the ember price still say it. */}
            {best ? <span className="ml-1.5 font-medium view-list:sr-only">· el más barato</span> : null}
          </span>
          <PhotoNote row={row} className="absolute bottom-3 left-3 view-list:hidden" />
        </span>
        <span className="flex flex-1 flex-col gap-3 p-4 view-list:min-w-0 view-list:gap-1.5 view-list:p-0">
          <span className="flex items-start justify-between gap-4">
            <span className="min-w-0 space-y-1">
              <span className="block font-heading text-lg leading-snug font-bold text-foreground">{row.vendor ?? 'Local sin nombre'}</span>
              <span className="line-clamp-2 block text-base text-muted-foreground">{row.product}</span>
            </span>
            <OfferPrice row={row} best={best} size="lg" className="shrink-0 text-right" />
          </span>
          <OfferTwoPrices row={row} />
          <OfferMeta row={row} place={place} inList className="text-sm" />
          <RatingResult line={favorite.id} />
          {row.observedAt ? (
            <span className="mt-auto block text-xs text-muted-foreground" suppressHydrationWarning>
              {seen(row.observedAt).replace(/^visto/, 'Precio visto')} en {row.source === 'carta' ? 'su propia carta' : 'la carta online'}
            </span>
          ) : null}
        </span>
      </button>
      {/* Beside the card's button, not in it. A list row has no room for it: the quick view has one. */}
      <FavoriteButton favorite={favorite} variant="photo" className="absolute top-2 right-2 view-list:hidden" />
    </article>
  );
}
