import { MapPin, Phone, Star, UtensilsCrossed } from 'lucide-react';
import { price, thumbnail } from '@/lib/format';
import { discountPct, type OfferRow } from '@/lib/offer-table';
import { cn } from '@/lib/utils';

/**
 * The pieces every view of a dish's line shares: the table row (from md),
 * the phone card and the quick view. Plain components, no state. Spans only
 * (laid out with block and flex): the phone card puts them inside a button,
 * where divs and paragraphs are not allowed.
 */

/** Price, the price before a discount with its percentage, and the price per piece. `size` follows the view. */
export function OfferPrice({ row, best = false, size = 'md', className }: { row: OfferRow; best?: boolean; size?: 'md' | 'lg' | 'xl'; className?: string }) {
  return (
    <span className={cn('tabular block', className)}>
      {row.originalPrice ? (
        <span className="block text-xs text-muted-foreground">
          <s>{price(row.originalPrice)}</s> <span className="font-medium text-primary">-{discountPct(row)} %</span>
        </span>
      ) : null}
      <span
        className={cn(
          'block leading-tight font-bold',
          size === 'md' && 'text-lg sm:text-xl',
          size === 'lg' && 'text-2xl',
          size === 'xl' && 'text-3xl',
          best ? 'text-ember' : 'text-foreground',
        )}
      >
        {price(row.price)}
      </span>
      {row.units ? (
        <span className="block text-xs text-muted-foreground">
          x{row.units} · {price(row.unitPrice)} c/u
        </span>
      ) : null}
    </span>
  );
}

/** Where it is, its rating and "Pedido directo", in one wrapping row. Renders nothing when there is nothing to say. */
export function OfferMeta({ row, place, className }: { row: OfferRow; place: string | null; className?: string }) {
  if (!place && !row.rating && !row.direct) return null;
  return (
    <span className={cn('flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground', className)}>
      {place ? (
        <span className="flex min-w-0 items-center gap-1.5">
          <MapPin className="size-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{place}</span>
        </span>
      ) : null}
      {row.rating ? (
        <span className="tabular flex items-center gap-1.5">
          <Star className="size-4 fill-current text-gilt" aria-hidden="true" />
          <span className="sr-only">Puntaje</span>
          {row.rating.toLocaleString('es-UY', { maximumFractionDigits: 1 })}
        </span>
      ) : null}
      {row.direct ? (
        <span className="flex items-center gap-1.5 font-medium text-primary">
          <Phone className="size-4" aria-hidden="true" />
          Pedido directo
        </span>
      ) : null}
    </span>
  );
}

/**
 * The line's photo filling its box (the box sets the size and shape), or a
 * plate icon when the place published none. `width` is the CSS width the box
 * reaches; `thumbnail` asks for twice that, sharp on phone screens.
 */
export function OfferPhoto({ row, width, eager = false, className }: { row: OfferRow; width: number; eager?: boolean; className?: string }) {
  if (!row.image) {
    return (
      // Display comes last: a caller's `block` must not undo the centring.
      <span className={cn('bg-muted text-muted-foreground/50', className, 'flex items-center justify-center')} aria-hidden="true">
        <UtensilsCrossed className="size-1/4 max-h-12 max-w-12 min-h-6 min-w-6" />
      </span>
    );
  }
  return (
    // Restaurant photos come from the menus' CDN or the restaurant's own site as-is; no referrer, as the crawler checked them.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={thumbnail(row.image, width)}
      alt=""
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      referrerPolicy="no-referrer"
      className={cn('bg-muted object-cover', className)}
    />
  );
}
