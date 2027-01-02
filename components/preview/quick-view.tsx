'use client';

import { ChevronLeft, ChevronRight, GalleryHorizontalEnd, Heart, X } from 'lucide-react';
import dynamic from 'next/dynamic';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { count } from '@/lib/format';
import type { PreviewCard } from '@/lib/preview';
import { useOverlayBack } from '@/lib/use-overlay-back';
import { cn } from '@/lib/utils';
import type { QuickViewState } from './use-quick-view';

const SwipeDeck = dynamic(() => import('./swipe-deck').then((module) => module.SwipeDeck));
const DeckSummary = dynamic(() => import('./deck-summary').then((module) => module.DeckSummary));

/** The card on the page of what the view shows: the one tapped, or its twin in the same list after stepping. */
function cardOf(id: string, opener: HTMLElement | null): HTMLElement | null {
  if (opener?.isConnected && opener.dataset.previewId === id) return opener;
  const list = opener?.closest('[data-preview-list]') ?? document;
  return [...list.querySelectorAll<HTMLElement>(`[data-preview-id="${CSS.escape(id)}"]`)].find((element) => element.offsetParent !== null) ?? null;
}

/**
 * The quick view of a list: one of its items at a time without leaving it,
 * with Anterior and Siguiente over the SAME filtered list in its order (as on
 * Cambio Uruguay's cars and properties), or as a deck of cards to choose from
 * (`SwipeDeck`). Phones: the whole screen, "Volver a la lista" in words at the
 * top and the steps fixed at the bottom with theirs, 48 px tall. From md: a
 * dialog, photo on the left. Arrow keys step too. Back (button or gesture)
 * closes it instead of leaving the page, and closing puts the focus on the
 * card of what was last shown. `page` draws an item (`QuickViewPage`),
 * `action` its way on to the page, always in view above the steps.
 */
export function QuickView({
  view,
  cards,
  noun,
  page,
  action,
  back = 'Volver a la lista',
}: {
  view: QuickViewState;
  cards: readonly PreviewCard[];
  /** "Lugar", "Plato", "Bebida" or "Opción", for "Lugar 3 de 61". */
  noun: string;
  page: ReactNode;
  action?: ReactNode;
  /** Where closing it leads, in words. */
  back?: string;
}) {
  const card = cards[view.index];
  const shown = view.open && card != null;
  useOverlayBack(shown, view.close);
  if (!card) return null;

  const { index, layout, chosen } = view;
  const isDeck = layout === 'cartas';
  const before = cards[index - 1];
  const after = cards[index + 1];
  const named = ({ title, subtitle }: PreviewCard) => [title, subtitle].filter(Boolean).join(', ');

  return (
    <Dialog open={shown} onOpenChange={(next) => (next ? null : view.close())}>
      <DialogContent
        showCloseButton={false}
        // Focus goes to the dialog itself, not its first button: a tap should not light up "Volver a la lista".
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus({ preventScroll: true });
        }}
        onCloseAutoFocus={(event) => {
          const opener = view.opener.current;
          const target = isDeck ? opener : (cardOf(card.id, opener) ?? opener);
          if (!target?.isConnected) return;
          event.preventDefault();
          target.focus({ preventScroll: true });
          // After stepping, the card of the last one may be far from the one tapped. A sideways row keeps its place.
          if (target !== opener && !target.closest('[data-slot="carousel"]')) target.scrollIntoView({ block: 'center' });
        }}
        onKeyDown={(event) => {
          if (isDeck || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
          if (event.key === 'ArrowLeft') view.step('prev');
          if (event.key === 'ArrowRight') view.step('next');
        }}
        className={cn(
          'flex flex-col gap-0 overflow-hidden bg-background p-0 ring-0 max-md:inset-0 max-md:h-dvh max-md:w-full max-md:max-w-none max-md:translate-x-0 max-md:translate-y-0 max-md:rounded-none sm:max-w-none md:h-[min(44rem,calc(100dvh-4rem))] md:rounded-2xl md:ring-1 md:ring-foreground/10',
          isDeck ? 'md:w-[min(30rem,calc(100vw-4rem))]' : 'md:w-[min(64rem,calc(100vw-4rem))]',
        )}
      >
        <header className="flex h-14 shrink-0 items-center gap-1 border-b border-border px-2 md:gap-2 md:px-3">
          <Button variant="ghost" className="h-11 px-2 text-base md:hidden" onClick={view.close}>
            <ChevronLeft className="size-5" aria-hidden="true" />
            {back}
          </Button>
          {isDeck ? (
            <>
              <span className="tabular ml-auto text-sm text-muted-foreground max-md:sr-only md:ml-2" aria-live="polite">
                {view.left === 1 ? 'Queda 1' : `Quedan ${count(view.left)}`}
              </span>
              <Button variant="ghost" className="ml-auto" onClick={view.showSummary} disabled={view.summary}>
                <Heart className={cn(chosen.length > 0 && 'fill-ember text-ember')} aria-hidden="true" />
                <span className="tabular">
                  {count(chosen.length)} {chosen.length === 1 ? 'elegido' : 'elegidos'}
                </span>
              </Button>
            </>
          ) : (
            <>
              <span className="tabular ml-auto text-sm text-muted-foreground md:ml-2" aria-live="polite">
                <span className="max-md:sr-only">{noun} </span>
                {count(index + 1)} de {count(cards.length)}
              </span>
              {cards.length > 1 ? (
                <Button variant="ghost" className="px-2.5 md:ml-auto" onClick={() => view.setLayout('cartas')}>
                  <GalleryHorizontalEnd aria-hidden="true" />
                  Deslizar
                </Button>
              ) : null}
            </>
          )}
          <Button variant="ghost" size="icon" className={cn('hidden md:inline-flex', !isDeck && cards.length < 2 && 'ml-auto')} onClick={view.close} aria-label="Cerrar">
            <X className="size-5" />
          </Button>
        </header>

        {isDeck ? (
          <>
            <DialogTitle className="sr-only">Elegir deslizando</DialogTitle>
            <DialogDescription className="sr-only">Una carta por vez: a la derecha lo que te tienta, que queda en tus favoritos; a la izquierda lo que no.</DialogDescription>
            {view.summary ? (
              <DeckSummary view={view} />
            ) : (
              <SwipeDeck
                card={card}
                next={view.upcoming != null ? cards[view.upcoming] : null}
                returned={view.returned}
                canUndo={view.canUndo}
                onChoose={view.choose}
                onUndo={view.undo}
                onOpen={() => view.setLayout('ficha')}
              />
            )}
          </>
        ) : (
          <>
            {page}
            <footer
              className={cn(
                'grid shrink-0 grid-cols-2 gap-3 border-t border-border bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]',
                action && 'md:grid-cols-[1fr_2fr_1fr]',
              )}
            >
              {action ? <div className="col-span-2 *:w-full md:order-2 md:col-span-1">{action}</div> : null}
              <Button
                variant="outline"
                size="lg"
                className="md:order-1"
                disabled={!before}
                onClick={() => view.step('prev')}
                aria-label={before ? `${noun} anterior: ${named(before)}` : undefined}
              >
                <ChevronLeft aria-hidden="true" />
                Anterior
              </Button>
              <Button
                variant="outline"
                size="lg"
                className="md:order-3"
                disabled={!after}
                onClick={() => view.step('next')}
                aria-label={after ? `${noun} siguiente: ${named(after)}` : undefined}
              >
                Siguiente
                <ChevronRight aria-hidden="true" />
              </Button>
            </footer>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** The body of one item: its picture and what there is to know. Give it a `key`, so each one starts at its top. */
export function QuickViewPage({ media, children }: { media: ReactNode; children: ReactNode }) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain md:grid md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:overflow-hidden">
      <div className="relative bg-muted md:h-full md:min-h-0">{media}</div>
      {/* Every gap is set here, small and on purpose: on a phone the button to the place has to show without scrolling. */}
      <div className="flex flex-col gap-3 px-5 pt-4 pb-5 md:gap-4 md:overflow-y-auto md:overscroll-contain md:px-6 md:pt-6 md:pb-6">{children}</div>
    </div>
  );
}
