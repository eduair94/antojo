import { Bike, MapPin, Phone, PhoneOff, ShoppingBag, Star, Store, UtensilsCrossed } from 'lucide-react';
import { PRICE_NOTE } from '@/components/cards/price-note';
import { cardPriceWords } from '@/lib/card-price';
import { price, thumbnail } from '@/lib/format';
import { discountPct, lowestUnitPrice, rowPrice, type OfferRow } from '@/lib/offer-table';
import { lowestPrice, priceVerdict, saving } from '@/lib/own-price';
import { NO_PHONE_LABEL } from '@/lib/phone-search';
import { photoNote } from '@/lib/photo-insight';
import { dietOptions } from '@/lib/diet-pages';
import { cn } from '@/lib/utils';
import { CardBadge } from './card-badge';
import { DietIcon, DietTags } from './diet-tags';

/**
 * The pieces every view of a dish's line shares: the table row (from md),
 * the phone card and the quick view. Plain components, no state. Spans only
 * (laid out with block and flex): the phone card puts them inside a button,
 * where divs and paragraphs are not allowed.
 */

/** Whose price the big number is, when the row can tell two apart or comes from a place's own menu; null for a plain app line. */
function priceSource(row: OfferRow): string | null {
  if (row.card?.counts) return null;
  if (row.source === 'carta') return 'en su carta';
  const verdict = priceVerdict(row);
  if (!verdict) return null;
  return verdict === 'own-cheaper' ? 'en su carta' : 'en PedidosYa';
}

/**
 * The line's lowest price (the app's or the place's own menu's, whichever is
 * lower, with whose it is), the app's price before a discount with its
 * percentage, and the price per piece. With the visitor's card the big number
 * is what they pay with it today, the price without it struck above; a
 * discount that is not for sure or not for today is a line under the price.
 * `size` follows the view.
 */
export function OfferPrice({ row, best = false, size = 'md', className }: { row: OfferRow; best?: boolean; size?: 'md' | 'lg' | 'xl'; className?: string }) {
  const source = priceSource(row);
  const { card } = row;
  return (
    <span className={cn('tabular block', className)}>
      {card?.counts ? (
        <span className="block text-xs text-muted-foreground">
          <span className="sr-only">Sin la tarjeta </span>
          <s>{price(lowestPrice(row))}</s>
        </span>
      ) : row.originalPrice ? (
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
        {price(rowPrice(row))}
      </span>
      {card ? (
        <span
          data-clarity-mask="true"
          className={cn('block text-xs', card.counts ? 'font-semibold text-primary' : 'text-muted-foreground', size !== 'xl' && cn('max-w-36', PRICE_NOTE))}
        >
          {cardPriceWords(card)}
        </span>
      ) : null}
      {source ? <span className="block text-xs text-muted-foreground">{source}</span> : null}
      {row.units ? (
        <span className="block text-xs text-muted-foreground">
          x{row.units} · {price(lowestUnitPrice(row))} c/u
        </span>
      ) : null}
    </span>
  );
}

/**
 * Both prices of a line whose place is on the app and also publishes its own
 * menu, in one sentence: what ordering from the place saves, that both charge
 * the same, or that the app is the cheaper one. Renders nothing for other lines.
 */
export function OfferTwoPrices({ row, className }: { row: OfferRow; className?: string }) {
  const verdict = priceVerdict(row);
  if (!verdict || row.ownPrice == null) return null;
  const saved = saving(row);
  return (
    <span className={cn('tabular block rounded-lg px-3 py-2 text-sm', saved ? 'bg-primary/10 text-foreground' : 'bg-muted text-muted-foreground', className)}>
      {saved ? (
        <>
          <span className="block font-semibold text-primary">
            Pidiendo directo ahorrás {price(saved.amount)} ({saved.pct}
            {'\u00a0%'})
          </span>
          <span className="block text-xs text-muted-foreground">
            En su carta {price(row.ownPrice)} · en PedidosYa {price(row.price)}
          </span>
        </>
      ) : verdict === 'same' ? (
        'Mismo precio en su carta y en PedidosYa'
      ) : (
        `En su carta ${price(row.ownPrice)}: por PedidosYa sale ${price(row.ownPrice - row.price)} menos`
      )}
    </span>
  );
}

/** Whether the place is known to deliver, in a few words with its icon. */
function handover(row: Pick<OfferRow, 'delivers' | 'source' | 'onApp'>): { icon: typeof Bike; label: string } {
  if (row.delivers) return { icon: Bike, label: 'Delivery' };
  if (row.delivers === false) return { icon: ShoppingBag, label: 'Solo retiro' };
  if (row.source === 'app') return { icon: Store, label: 'Envío sin confirmar' };
  return { icon: Store, label: row.onApp ? 'De su propia carta: consultá el envío' : 'Fuera de PedidosYa: consultá el envío' };
}

/** Where it is, its rating, whether it delivers, "Pedido directo" or that Google Maps has no phone for it, the best card discount, and the diets its menu states, on this line or on others, in one wrapping row. */
export function OfferMeta({ row, place, inList, className }: { row: OfferRow; place: string | null; inList?: boolean; className?: string }) {
  const { icon: HandoverIcon, label: handoverLabel } = handover(row);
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
      <span className="flex items-center gap-1.5">
        <HandoverIcon className="size-4 shrink-0" aria-hidden="true" />
        {handoverLabel}
      </span>
      {row.direct ? (
        <span className="flex items-center gap-1.5 font-medium text-primary">
          <Phone className="size-4" aria-hidden="true" />
          Pedido directo
        </span>
      ) : row.noPhone ? (
        <span className="flex items-center gap-1.5">
          <PhoneOff className="size-4 shrink-0" aria-hidden="true" />
          {NO_PHONE_LABEL}
        </span>
      ) : null}
      {row.cards ? <CardBadge summary={row.cards} line={row} lead={inList || undefined} /> : null}
      <DietTags line={row} />
      {row.menuDiets?.length ? (
        <span className="flex items-center gap-1.5 font-medium text-foreground">
          <DietIcon diet={row.menuDiets[0]} className="size-4 shrink-0" />
          Su carta tiene {dietOptions(row.menuDiets)}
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

/** "Imagen de marca" / "Imagen ilustrativa" over a photo that is not the place's own; nothing for a real photo. Place it with `className`. */
export function PhotoNote({ row, className }: { row: OfferRow; className?: string }) {
  const note = row.image ? photoNote(row.look) : null;
  if (!note) return null;
  return <span className={cn('rounded-full bg-background/90 px-2.5 py-1 text-xs font-medium text-foreground shadow-sm backdrop-blur-sm', className)}>{note}</span>;
}
