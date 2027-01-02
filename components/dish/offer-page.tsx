'use client';

import { ArrowRight, Clock, CreditCard, Eye, PhoneOff, Truck } from 'lucide-react';
import { FavoriteButton } from '@/components/favorites/favorite-button';
import { AskAddress } from '@/components/address/ask-address';
import { HolidayNote } from '@/components/order/holiday-note';
import { OpenLine, useOpenNow } from '@/components/order/open-line';
import { OrderButtons } from '@/components/order/order-buttons';
import { PlaceReachNote, usePlaceReach } from '@/components/order/place-reach';
import { GoLink } from '@/components/preview/go-link';
import { QuickViewPage } from '@/components/preview/quick-view';
import { RateLine } from '@/components/ratings/rate-line';
import { ReportButton } from '@/components/report/report-button';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { bankList, CARD_DISCOUNTS_ID } from '@/lib/card-discounts';
import { hardlyServes } from '@/lib/delivery';
import { contactId, rowFavorite } from '@/lib/favorites';
import { seen } from '@/lib/format';
import type { OfferRow } from '@/lib/offer-table';
import { orderLinks } from '@/lib/order-channels';
import { NO_PHONE_DETAIL } from '@/lib/phone-search';
import type { NewTried } from '@/lib/tried';
import { OfferMeta, OfferPhoto, OfferPrice, OfferTwoPrices, PhotoNote } from './offer-parts';

/**
 * One line of a place's menu in the quick view: the photo, the price, and
 * what to know before calling (does it reach me, is it open) right above the
 * ways to order.
 */
export function OfferPage({
  row,
  best,
  place,
  from,
  onNear,
  dish,
  tried,
  onGo,
}: {
  row: OfferRow;
  /** The cheapest of its whole list. */
  best: boolean;
  /** Where it is, as its list says it. */
  place: string | null;
  /** Label of the visitor's saved address. */
  from?: string;
  /** Leaves the place for the list of those near the visitor's address; absent when there are none. */
  onNear?: () => void;
  /** Slug of the dish the list is of, for a report. */
  dish?: string;
  /** The same dish as "Lo probé" keeps it: rating a line marks it. */
  tried?: NewTried;
  /** Told when the visitor goes on to the place's page. */
  onGo: (leaves: boolean) => void;
}) {
  const served = usePlaceReach(row.lat != null && row.lng != null ? { lat: row.lat, lng: row.lng, delivers: row.delivers } : null);
  const canOrder = orderLinks(row.order).length > 0;
  const openNow = useOpenNow(canOrder ? (row.source === 'carta' ? row.vendorId : `app:${row.vendorId}`) : null);
  const unlikely = served != null && hardlyServes(served.reach);
  const onOwnMenu = row.source === 'carta';
  const favorite = rowFavorite(row);
  // The meta row already says "Delivery" or "Solo retiro"; only the unknown case needs the longer words.
  const delivery = !onOwnMenu
    ? null
    : row.onApp
      ? 'Lo leímos en su propia carta. El local también está en PedidosYa: preguntale si lo manda'
      : 'No está en PedidosYa y no sabemos si hace envíos: preguntalo al llamar';

  return (
    <QuickViewPage
      media={
        <>
          <OfferPhoto row={row} width={640} eager className="aspect-[4/3] w-full md:aspect-auto md:h-full" />
          {best ? <span className="absolute top-3 left-3 rounded-full bg-ember px-3 py-1 text-sm font-semibold text-ember-foreground shadow-sm">El más barato</span> : null}
          <PhotoNote row={row} className="absolute bottom-3 left-3" />
        </>
      }
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <DialogTitle className="font-heading text-2xl leading-tight font-bold text-foreground">{row.vendor ?? 'Local sin nombre'}</DialogTitle>
          <DialogDescription className="text-base leading-snug text-muted-foreground">{row.product}</DialogDescription>
        </div>
        <FavoriteButton favorite={favorite} />
      </div>

      <OfferPrice row={row} best={best} size="xl" />

      {/* What to know before calling: does it reach me, is it open. Then the order, without leaving the list: call, write, its website or the app. */}
      {served ? (
        <PlaceReachNote served={served}>
          {unlikely && onNear ? (
            <button type="button" onClick={onNear} className="inline-flex min-h-10 items-center font-medium text-foreground underline underline-offset-4">
              Ver los que quedan cerca de {served.label}
            </button>
          ) : null}
        </PlaceReachNote>
      ) : from ? null : (
        <AskAddress title="¿Te lo envían a tu casa?" className="py-3">
          Antes de llamar, poné tu dirección y te decimos si te queda cerca.
        </AskAddress>
      )}
      {canOrder ? <OpenLine now={openNow} /> : null}
      {canOrder ? <HolidayNote /> : null}
      <OrderButtons
        channels={row.order}
        vendorId={contactId(favorite.id) ?? row.vendorId}
        place={row.vendor ?? 'este local'}
        size="lg"
        quiet={unlikely || openNow?.open === false}
      />
      <RateLine key={favorite.id} favorite={favorite} tried={tried} heart="after" from="quick_view" className="rounded-xl bg-muted/60 p-3" />

      {row.ownPrice != null && row.ownHref ? (
        <div className="space-y-2">
          <OfferTwoPrices row={row} />
          <p className="text-xs text-muted-foreground">
            El precio de su carta es el que el local publica en su sitio; en la app se suman el envío y sus cargos. Confirmalo con el local al pedir.{' '}
            <GoLink href={row.ownHref} onGo={onGo} className="font-medium text-foreground underline underline-offset-2">
              Ver su carta
            </GoLink>
          </p>
        </div>
      ) : null}

      <div className="flex flex-col gap-1.5 text-sm text-muted-foreground">
        <OfferMeta row={row} place={place} />
        <ul className="flex flex-col gap-1.5">
          <li className="flex items-center gap-1.5" suppressHydrationWarning>
            <Clock className="size-4 shrink-0" aria-hidden="true" />
            Precio {seen(row.observedAt)} en {onOwnMenu ? 'su propia carta, por lo general para comer ahí' : 'la carta online'}
          </li>
          {delivery ? (
            <li className="flex items-start gap-1.5">
              <Truck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {delivery}
            </li>
          ) : null}
          {row.cards ? (
            <li className="flex items-start gap-1.5">
              <CreditCard className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>
                El descuento con tarjeta es de {bankList(row.cards.banks)} y suele valer al pagar en el local.{' '}
                <GoLink href={`${row.href.split('#')[0]}#${CARD_DISCOUNTS_ID}`} onGo={onGo} className="py-3 font-medium text-foreground underline underline-offset-2">
                  Ver con qué tarjetas
                </GoLink>
              </span>
            </li>
          ) : null}
          {row.noPhone ? (
            <li className="flex items-start gap-1.5">
              <PhoneOff className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {NO_PHONE_DETAIL}
            </li>
          ) : null}
          {row.image && row.look?.ingredients.length ? (
            <li className="flex items-start gap-1.5">
              <Eye className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>En la foto se ve: {row.look.ingredients.join(', ')}</span>
            </li>
          ) : null}
        </ul>
      </div>

      <Button asChild size="lg" variant={canOrder ? 'outline' : 'default'} className="mt-1 w-full">
        <GoLink href={row.href} onGo={onGo}>
          {onOwnMenu ? 'Ver el lugar y su carta' : canOrder ? 'Ver el local y su carta' : 'Ver el local y cómo pedir'}
          <ArrowRight aria-hidden="true" />
        </GoLink>
      </Button>
      <ReportButton
        target={{ kind: 'line', dish, place: row.vendor ?? 'este local', line: { id: row.productId, seller: row.vendorId, name: row.product, price: row.price } }}
        label="Reportar un error de este producto"
      />
    </QuickViewPage>
  );
}
