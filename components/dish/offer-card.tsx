import { seen } from '@/lib/format';
import type { OfferRow } from '@/lib/offer-table';
import { cn } from '@/lib/utils';
import { OfferMeta, OfferPhoto, OfferPrice } from './offer-parts';

/**
 * One line of a dish's list: a card led by the photo across its whole width,
 * the place as the title, the line and its price under it, and where it is.
 * One per row on phones, a grid from md (cards fill the grid cell's height).
 * The whole card is one button that opens the quick view (the place's page is
 * one tap further, from there).
 */
export function OfferCard({ row, rank, best, place, onOpen }: { row: OfferRow; rank: number; best: boolean; place: string | null; onOpen: () => void }) {
  return (
    <article className={cn('h-full overflow-hidden rounded-2xl border border-border bg-card shadow-xs transition-shadow hover:shadow-md', best && 'border-gilt bg-gilt/10')}>
      <button
        type="button"
        data-offer-key={row.key}
        onClick={onOpen}
        aria-haspopup="dialog"
        className="flex h-full w-full flex-col text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:ring-inset [&_img]:transition-transform [&_img]:duration-300 hover:[&_img]:scale-[1.03]"
      >
        <span className="relative block overflow-hidden">
          <OfferPhoto row={row} width={420} className={cn('block w-full', row.image ? 'aspect-[16/10]' : 'aspect-[16/7] md:aspect-[16/10]')} />
          <span
            className={cn(
              'tabular absolute top-3 left-3 flex h-8 min-w-8 items-center justify-center rounded-full px-2.5 text-sm font-semibold shadow-sm',
              best ? 'bg-ember text-ember-foreground' : 'bg-card text-foreground',
            )}
          >
            <span className="sr-only">Puesto </span>
            {rank}
            {best ? <span className="ml-1.5 font-medium">· el más barato</span> : null}
          </span>
        </span>
        <span className="flex flex-1 flex-col gap-3 p-4">
          <span className="flex items-start justify-between gap-4">
            <span className="min-w-0 space-y-1">
              <span className="block font-heading text-lg leading-snug font-bold text-foreground">{row.vendor ?? 'Local sin nombre'}</span>
              <span className="line-clamp-2 text-base text-muted-foreground">{row.product}</span>
            </span>
            <OfferPrice row={row} best={best} size="lg" className="shrink-0 text-right" />
          </span>
          <OfferMeta row={row} place={place} className="text-sm" />
          {row.observedAt ? (
            <span className="mt-auto block text-xs text-muted-foreground" suppressHydrationWarning>
              {seen(row.observedAt).replace(/^visto/, 'Precio visto')} en la carta online
            </span>
          ) : null}
        </span>
      </button>
    </article>
  );
}
