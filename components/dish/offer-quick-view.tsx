'use client';

import { ArrowRight, ChevronLeft, ChevronRight, Clock, CreditCard, Eye, PhoneOff, Truck, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { FavoriteButton } from '@/components/favorites/favorite-button';
import { AskAddress } from '@/components/address/ask-address';
import { HolidayNote } from '@/components/order/holiday-note';
import { OpenLine, useOpenNow } from '@/components/order/open-line';
import { OrderButtons } from '@/components/order/order-buttons';
import { PlaceReachNote, usePlaceReach } from '@/components/order/place-reach';
import { RateLine } from '@/components/ratings/rate-line';
import { ReportButton } from '@/components/report/report-button';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { bankList, CARD_DISCOUNTS_ID } from '@/lib/card-discounts';
import { hardlyServes } from '@/lib/delivery';
import { contactId, rowFavorite } from '@/lib/favorites';
import { count, seen } from '@/lib/format';
import { offerPlace, type OfferRow } from '@/lib/offer-table';
import { orderLinks } from '@/lib/order-channels';
import { NO_PHONE_DETAIL } from '@/lib/phone-search';
import type { NewTried } from '@/lib/tried';
import { useOverlayBack } from '@/lib/use-overlay-back';
import { OfferMeta, OfferPhoto, OfferPrice, OfferTwoPrices, PhotoNote } from './offer-parts';

/**
 * One line of a dish's list at a time, without leaving the list, with
 * Anterior and Siguiente to go through the SAME filtered list in its order
 * (as on Cambio Uruguay's cars and properties). Phones: the whole screen,
 * "Volver a la lista" in words at the top and the two steps fixed at the
 * bottom with their words, 48 px tall. From md: a dialog, photo on the left.
 * Arrow keys step too. Back (button or gesture) closes it instead of leaving
 * the page, and closing puts the focus on the card of the line last shown.
 */
export function OfferQuickView({
  rows,
  index,
  open,
  onIndexChange,
  onClose,
  onNear,
  from,
  withCity,
  noun,
  cheapestFirst,
  dish,
  tried,
}: {
  /** The list as filtered and ordered on the page. */
  rows: OfferRow[];
  /** Line shown (kept after closing, so the dialog fades out with it); null before the first open. */
  index: number | null;
  open: boolean;
  onIndexChange: (index: number, direction: 'prev' | 'next') => void;
  onClose: () => void;
  /** Leaves the place for the list of those near the visitor's address; absent when there are none. */
  onNear?: () => void;
  /** Label of the visitor's saved address, for "a 1,2 km de Casa". */
  from?: string;
  withCity: boolean;
  /** "lugar" or "opción", for "Lugar 3 de 61". */
  noun: 'lugar' | 'opción';
  /** The list is cheapest first and unfiltered: its first line is the cheapest. */
  cheapestFirst: boolean;
  /** Slug of the dish the list is of, for a report. */
  dish?: string;
  /** The same dish as "Lo probé" keeps it: rating a line marks it. */
  tried?: NewTried;
}) {
  const row = index != null ? rows[index] : undefined;
  const shown = open && row != null;
  useOverlayBack(shown, onClose);
  const served = usePlaceReach(row && row.lat != null && row.lng != null ? { lat: row.lat, lng: row.lng, delivers: row.delivers } : null);
  const openNow = useOpenNow(shown && orderLinks(row.order).length > 0 ? (row.source === 'carta' ? row.vendorId : `app:${row.vendorId}`) : null);
  const unlikely = served != null && hardlyServes(served.reach);
  const position = index ?? -1;
  const hasPrev = position > 0;
  const hasNext = position >= 0 && position < rows.length - 1;
  const step = (direction: 'prev' | 'next') => {
    const next = position + (direction === 'prev' ? -1 : 1);
    if (next >= 0 && next < rows.length) onIndexChange(next, direction);
  };

  // A new line starts at the top of the scrolling body, as a new page would.
  const body = useRef<HTMLDivElement>(null);
  // Braces matter: Chrome's scrollTo now returns a promise, which React would take for a cleanup function.
  useEffect(() => {
    body.current?.scrollTo({ top: 0 });
  }, [index]);

  if (!row) return null;
  const best = cheapestFirst && position === 0;
  const place = offerPlace(row, { from, withCity });
  const label = noun === 'lugar' ? 'Lugar' : 'Opción';
  const onOwnMenu = row.source === 'carta';
  const favorite = rowFavorite(row);
  const canOrder = orderLinks(row.order).length > 0;
  // The meta row already says "Delivery" or "Solo retiro"; only the unknown case needs the longer words.
  const delivery = !onOwnMenu
    ? null
    : row.onApp
      ? 'Lo leímos en su propia carta. El local también está en PedidosYa: preguntale si lo manda'
      : 'No está en PedidosYa y no sabemos si hace envíos: preguntalo al llamar';

  return (
    <Dialog open={shown} onOpenChange={(next) => (next ? null : onClose())}>
      <DialogContent
        showCloseButton={false}
        // Focus goes to the dialog itself, not its first button: a tap should not light up "Volver a la lista".
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus({ preventScroll: true });
        }}
        onCloseAutoFocus={(event) => {
          // Back to the card of the line last shown (the visitor may have stepped far from the one tapped).
          // The phone cards and the table both carry the key; only one of them is displayed.
          const target = [...document.querySelectorAll<HTMLElement>(`[data-offer-key="${CSS.escape(row.key)}"]`)].find((element) => element.offsetParent !== null);
          if (!target) return;
          event.preventDefault();
          target.focus({ preventScroll: true });
          target.scrollIntoView({ block: 'center' });
        }}
        onKeyDown={(event) => {
          if (event.target instanceof HTMLInputElement) return;
          if (event.key === 'ArrowLeft') step('prev');
          if (event.key === 'ArrowRight') step('next');
        }}
        className="flex flex-col gap-0 overflow-hidden bg-background p-0 ring-0 max-md:inset-0 max-md:h-dvh max-md:w-full max-md:max-w-none max-md:translate-x-0 max-md:translate-y-0 max-md:rounded-none sm:max-w-none md:h-[min(44rem,calc(100dvh-4rem))] md:w-[min(64rem,calc(100vw-4rem))] md:rounded-2xl md:ring-1 md:ring-foreground/10"
      >
        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-2 md:px-3">
          <Button variant="ghost" className="h-11 px-2 text-base md:hidden" onClick={onClose}>
            <ChevronLeft className="size-5" aria-hidden="true" />
            Volver a la lista
          </Button>
          <span className="tabular ml-auto text-sm text-muted-foreground md:ml-2" aria-live="polite">
            {label} {count(position + 1)} de {count(rows.length)}
          </span>
          <Button variant="ghost" size="icon" className="hidden md:ml-auto md:inline-flex" onClick={onClose} aria-label="Cerrar">
            <X className="size-5" />
          </Button>
        </header>

        <div ref={body} className="min-h-0 flex-1 overflow-y-auto overscroll-contain md:grid md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:overflow-hidden">
          <div className="relative bg-muted md:h-full">
            <OfferPhoto key={row.key} row={row} width={640} eager className="aspect-[4/3] w-full md:aspect-auto md:h-full" />
            {best ? <span className="absolute top-3 left-3 rounded-full bg-ember px-3 py-1 text-sm font-semibold text-ember-foreground shadow-sm">El más barato</span> : null}
            <PhotoNote row={row} className="absolute bottom-3 left-3" />
          </div>

          {/* Every gap is set here, small and on purpose: on a phone the button to the place has to show without scrolling. */}
          <div className="flex flex-col gap-3 px-5 pt-4 pb-5 md:gap-4 md:overflow-y-auto md:overscroll-contain md:px-6 md:pt-6 md:pb-6">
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
                  <Link href={row.ownHref} className="font-medium text-foreground underline underline-offset-2">
                    Ver su carta
                  </Link>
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
                      <Link href={`${row.href.split('#')[0]}#${CARD_DISCOUNTS_ID}`} className="py-3 font-medium text-foreground underline underline-offset-2">
                        Ver con qué tarjetas
                      </Link>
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
              <Link href={row.href}>
                {onOwnMenu ? 'Ver el lugar y su carta' : canOrder ? 'Ver el local y su carta' : 'Ver el local y cómo pedir'}
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
            <ReportButton
              target={{ kind: 'line', dish, place: row.vendor ?? 'este local', line: { id: row.productId, seller: row.vendorId, name: row.product, price: row.price } }}
              label="Reportar un error de este producto"
            />
          </div>
        </div>

        <nav
          aria-label={`Recorrer la lista: ${label.toLowerCase()} anterior o siguiente`}
          className="grid shrink-0 grid-cols-2 gap-3 border-t border-border bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          <Button
            variant="outline"
            size="lg"
            disabled={!hasPrev}
            onClick={() => step('prev')}
            aria-label={hasPrev ? `${label} anterior: ${rows[position - 1].vendor ?? 'local sin nombre'}` : undefined}
          >
            <ChevronLeft aria-hidden="true" />
            Anterior
          </Button>
          <Button
            variant="outline"
            size="lg"
            disabled={!hasNext}
            onClick={() => step('next')}
            aria-label={hasNext ? `${label} siguiente: ${rows[position + 1].vendor ?? 'local sin nombre'}` : undefined}
          >
            Siguiente
            <ChevronRight aria-hidden="true" />
          </Button>
        </nav>
      </DialogContent>
    </Dialog>
  );
}
