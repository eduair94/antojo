import { ChevronDown, Star } from 'lucide-react';
import Link from 'next/link';
import { EntryMark } from '@/components/tops/entry-mark';
import { Skeleton } from '@/components/ui/skeleton';
import { ASK_HERE, daysText, shortDays } from '@/lib/card-offers';
import { dishPrice, distinctDeals, DISHES_SHOWN, shortCap, type ListedPlace } from '@/lib/card-places';
import { cityName, distance } from '@/lib/format';
import { dealNumber, type MyDeal } from '@/lib/my-cards';
import type { OfferRow } from '@/lib/offer-table';
import { kindInfo } from '@/lib/places';
import { cn } from '@/lib/utils';
import { DishTile } from './dish-tile';

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
/** "De lunes a jueves · Tope de $2.000 por mes". */
const terms = ({ daysKnown, days }: MyDeal, cap: string | null) => [capital(daysKnown ? daysText(days) : 'preguntá qué días'), cap].filter(Boolean).join(' · ');

/** The discount as the stub of a coupon, torn off along the dashed line. */
function Stub({ deal, ask }: { deal: MyDeal; ask?: boolean }) {
  const upTo = !deal.sure && deal.label !== '2x1';
  const days = deal.daysKnown ? shortDays(deal.days) : null;
  return (
    <div className="relative flex w-28 shrink-0 flex-col items-center justify-center border-l-2 border-dashed border-card bg-primary px-2 py-3 text-center text-primary-foreground sm:w-32">
      <span aria-hidden="true" className="absolute -top-2 -left-[9px] size-4 rounded-full border border-border bg-background" />
      <span aria-hidden="true" className="absolute -bottom-2 -left-[9px] size-4 rounded-full bg-card" />
      {upTo ? <span className="text-xs leading-none">Hasta</span> : null}
      <strong className="tabular font-heading text-3xl leading-none font-extrabold">{deal.label}</strong>
      <span className="mt-1.5 text-xs leading-tight font-semibold">{deal.bankName}</span>
      <span className="text-xs leading-tight">{ask ? 'preguntá si vale' : (days ?? (deal.daysKnown ? 'todos los días' : 'preguntá qué días'))}</span>
    </div>
  );
}

/**
 * A place with a discount for the cards chosen: who it is, the best discount,
 * its dishes at the price the card makes, and the conditions. `dishes`:
 * undefined while they are read.
 */
export function PlaceCard({
  place,
  dishes,
  ids,
  day,
  today,
  label,
  selected = false,
  onHover,
  className,
}: {
  place: ListedPlace;
  dishes: readonly OfferRow[] | undefined;
  ids: ReadonlySet<string>;
  day?: number;
  /** Until the browser says which day it is, a price that depends on it is not counted. */
  today: number;
  /** The name of the address distances are from. */
  label?: string;
  selected?: boolean;
  onHover?: (id: string | null) => void;
  className?: string;
}) {
  const [best, ...others] = distinctDeals(place.offers);
  const cap = shortCap(best.cap);
  // What the line leaves out: the other discounts, and the best one's limit when it was cut.
  const explained = cap === best.cap ? others : [best, ...others];
  const away = distance(place.away);
  const where = [place.street, place.city ? cityName(place.city) : null].filter(Boolean).join(', ');
  const shown = dishes?.slice(0, DISHES_SHOWN) ?? [];
  const plain = !shown.some(({ image }) => image);
  return (
    <article
      onPointerEnter={onHover ? () => onHover(place.id) : undefined}
      onPointerLeave={onHover ? () => onHover(null) : undefined}
      className={cn(
        'flex w-full min-w-0 flex-col overflow-hidden rounded-2xl border bg-card shadow-xs',
        selected ? 'border-ember ring-2 ring-ember/30' : 'border-border',
        className,
      )}
    >
      <div className="flex">
        <div className="flex min-w-0 flex-1 items-start gap-3 p-3 sm:p-4">
          <EntryMark entry={place} />
          <div className="min-w-0 flex-1">
            <h3 className="font-heading text-base leading-snug font-bold sm:text-lg">
              <Link href={place.href} prefetch={false} className="-my-2 inline-block rounded-sm py-2 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
                {place.name}
              </Link>
            </h3>
            <p className="tabular flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
              {place.rating ? (
                <span className="inline-flex items-center gap-1 font-medium text-foreground">
                  <Star className="size-3.5 fill-current text-gilt" aria-hidden="true" />
                  <span className="sr-only">Puntaje</span>
                  {place.rating.toLocaleString('es-UY', { maximumFractionDigits: 1 })}
                </span>
              ) : null}
              {place.kind ? <span>{kindInfo(place.kind).one}</span> : null}
              {away ? <span title={label ? `Desde ${label}` : undefined}>a {away}</span> : null}
            </p>
            {where ? <p className="truncate text-sm text-muted-foreground">{where}</p> : null}
          </div>
        </div>
        <Stub deal={best} ask={place.cards.ask} />
      </div>

      {place.menu ? (
        dishes === undefined ? (
          <div aria-hidden="true" className="grid grid-cols-3 gap-2 px-3 pt-1 pb-3 sm:gap-3 sm:px-4">
            {Array.from({ length: DISHES_SHOWN }, (_, index) => (
              <div key={index}>
                <Skeleton className="aspect-[4/3] w-full rounded-lg" />
                <Skeleton className="mt-2 h-4 w-4/5" />
                <Skeleton className="mt-8 h-5 w-1/2" />
              </div>
            ))}
          </div>
        ) : dishes.length > 0 ? (
          <ul aria-label={`Platos de ${place.name}`} className={cn('px-3 pt-1 pb-3 sm:px-4', plain ? 'divide-y divide-border' : 'grid grid-cols-3 gap-2 sm:gap-3')}>
            {shown.map((row) => (
              <li key={row.key} className="min-w-0">
                <DishTile row={row} cost={dishPrice(row, ids, day, today)} bank={best.bank} plain={plain} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-3 pb-3 text-sm text-muted-foreground sm:px-4">Mirá sus precios en la carta completa.</p>
        )
      ) : null}

      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 border-t border-border px-3 py-1 text-sm sm:px-4">
        {explained.length > 0 ? (
          <details className="group/terms min-w-0 flex-1 basis-40">
            <summary className="flex min-h-10 cursor-pointer list-none items-center gap-1 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
              <span className="min-w-0 text-muted-foreground">
                {terms(best, cap)}{' '}
                <span className="font-medium text-foreground underline underline-offset-4">
                  {others.length === 0 ? 'Ver el tope' : others.length === 1 ? 'y otro descuento' : `y otros ${others.length}`}
                </span>
              </span>
              <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open/terms:rotate-180" aria-hidden="true" />
            </summary>
            <ul className="space-y-1 pb-2">
              {explained.map((deal) => (
                <li key={`${deal.bank}-${deal.label}-${deal.kind}-${deal.days}-${deal.cap}`}>
                  <strong className="font-semibold">
                    {dealNumber(deal)} con {deal.bankName}
                  </strong>
                  : <span className="text-muted-foreground">{terms(deal, deal.cap)}</span>
                </li>
              ))}
            </ul>
          </details>
        ) : (
          <p className="min-w-0 flex-1 basis-40 py-2 text-muted-foreground">{terms(best, cap)}</p>
        )}
        <Link
          href={place.menu ? `${place.href.replace(/#.*$/, '')}#carta` : place.href}
          prefetch={false}
          className="inline-flex min-h-10 shrink-0 items-center rounded-md font-medium text-primary underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {place.menu ? 'Ver la carta' : 'Ver el lugar'}
          <span className="sr-only"> de {place.name}</span>
        </Link>
      </div>
      {place.cards.ask ? <p className="border-t border-border bg-muted/60 px-3 py-2 text-xs sm:px-4">Lo publican para otros locales de la cadena: {ASK_HERE}.</p> : null}
    </article>
  );
}

/** A place on its way. */
export function PlaceCardSkeleton() {
  return <Skeleton className="h-80 w-full rounded-2xl" />;
}
