'use client';

import { ArrowRight, ChevronLeft, ChevronRight, Clock, Truck, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { count, seen } from '@/lib/format';
import { offerPlace, type OfferRow } from '@/lib/offer-table';
import { useOverlayBack } from '@/lib/use-overlay-back';
import { OfferMeta, OfferPhoto, OfferPrice } from './offer-parts';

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
  from,
  withCity,
  noun,
  cheapestFirst,
}: {
  /** The list as filtered and ordered on the page. */
  rows: OfferRow[];
  /** Line shown (kept after closing, so the dialog fades out with it); null before the first open. */
  index: number | null;
  open: boolean;
  onIndexChange: (index: number, direction: 'prev' | 'next') => void;
  onClose: () => void;
  /** Label of the visitor's saved address, for "a 1,2 km de Casa". */
  from?: string;
  withCity: boolean;
  /** "lugar" or "opción", for "Lugar 3 de 61". */
  noun: 'lugar' | 'opción';
  /** The list is cheapest first and unfiltered: its first line is the cheapest. */
  cheapestFirst: boolean;
}) {
  const row = index != null ? rows[index] : undefined;
  const shown = open && row != null;
  useOverlayBack(shown, onClose);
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
  const delivery = row.delivers === false ? 'Solo para retirar en el local' : row.delivers ? 'Hace envíos por la app' : null;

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
          </div>

          <div className="space-y-5 px-5 pt-5 pb-6 md:overflow-y-auto md:overscroll-contain md:px-6 md:pt-6">
            <div className="space-y-1">
              <DialogTitle className="font-heading text-2xl leading-tight font-bold text-foreground">{row.vendor ?? 'Local sin nombre'}</DialogTitle>
              <DialogDescription className="text-base text-muted-foreground">{row.product}</DialogDescription>
            </div>

            <OfferPrice row={row} best={best} size="xl" />

            <OfferMeta row={row} place={place} className="text-sm" />

            <ul className="space-y-2 text-sm text-muted-foreground">
              <li className="flex items-center gap-2" suppressHydrationWarning>
                <Clock className="size-4 shrink-0" aria-hidden="true" />
                Precio {seen(row.observedAt)} en la carta online
              </li>
              {delivery ? (
                <li className="flex items-center gap-2">
                  <Truck className="size-4 shrink-0" aria-hidden="true" />
                  {delivery}
                </li>
              ) : null}
            </ul>

            <Button asChild size="lg" className="w-full">
              <Link href={`/local/${row.vendorId}`}>
                Ver el local y cómo pedir
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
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
