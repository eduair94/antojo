'use client';

import { Check, X } from 'lucide-react';
import type { RefObject } from 'react';
import { askSignIn } from '@/components/auth/ask-sign-in';
import { useAuth } from '@/components/auth/auth-store';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { CARD_BANKS, hasBank, tapBank, tapCard, type BankCard, type CardBank, type CardBook } from '@/lib/my-cards';
import { hasItem } from '@/lib/saved-list';
import { useOverlayBack } from '@/lib/use-overlay-back';
import { cn } from '@/lib/utils';
import { cardStore, useCardBook } from './cards-store';

const KINDS = [
  { kind: 'credit', label: 'Crédito' },
  { kind: 'debit', label: 'Débito o prepaga' },
] as const;

const FOCUS = 'focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none';

/** The cards of a bank, to say which one: optional, it turns "Desde" into the exact price. */
function BankCards({ book, bank }: { book: CardBook; bank: CardBank }) {
  const pill = (card: BankCard) => {
    const chosen = hasItem(book, card.id);
    return (
      <button
        key={card.id}
        type="button"
        aria-pressed={chosen}
        onClick={() => cardStore.set(tapCard(cardStore.get(), bank, card, Date.now()))}
        className={cn(
          'inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-left text-sm font-medium transition-colors',
          FOCUS,
          chosen ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card hover:bg-muted',
        )}
      >
        {chosen ? <Check className="size-4 shrink-0" aria-hidden="true" /> : null}
        {card.name}
      </button>
    );
  };
  return (
    <div className="space-y-3 px-3 pb-3">
      <p className="text-sm text-muted-foreground">¿Cuál tenés? Si la marcás, ves el precio exacto.</p>
      {KINDS.map(({ kind, label }) => {
        const cards = bank.cards.filter((card) => card.kind === kind);
        return cards.length > 0 ? (
          <div key={kind} role="group" aria-label={`${label} de ${bank.name}`}>
            <p className="mb-1.5 text-sm font-semibold">{label}</p>
            <div className="flex flex-wrap gap-2">{cards.map(pill)}</div>
          </div>
        ) : null;
      })}
    </div>
  );
}

/** Where the cards are kept, and the way to have them everywhere. */
function Kept({ any, onSignIn }: { any: boolean; onSignIn: () => void }) {
  const auth = useAuth();
  if (auth.status === 'signed-in') return <p className="text-sm text-muted-foreground">Se guardan en tu cuenta.</p>;
  return (
    <p className="text-sm text-muted-foreground">
      Se guardan en este dispositivo.
      {any && auth.status === 'signed-out' ? (
        <>
          {' '}
          <button
            type="button"
            onClick={onSignIn}
            className={cn('-my-2 inline-flex min-h-10 items-center rounded-md font-medium text-foreground underline underline-offset-4', FOCUS)}
          >
            Guardarlas en mi cuenta
          </button>
        </>
      ) : null}
    </p>
  );
}

/**
 * "Mis tarjetas": one tap on each bank is enough. The bank then unfolds its
 * cards, for who wants the exact price. Every tap is saved at once; "Listo" only closes.
 */
export function CardsDialog({ open, returnFocus, onClose }: { open: boolean; returnFocus: RefObject<HTMLElement | null>; onClose: (popped: boolean) => void }) {
  const book = useCardBook();
  useOverlayBack(open, () => onClose(true));
  const any = book.items.length > 0;

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose(false))}>
      <DialogContent
        showCloseButton={false}
        // Which cards somebody has is never recorded.
        data-clarity-mask="true"
        className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 text-base sm:max-w-md"
        onCloseAutoFocus={(event) => {
          const target = returnFocus.current;
          if (!target?.isConnected) return;
          event.preventDefault();
          target.focus();
        }}
      >
        <DialogHeader className="shrink-0 px-5 pt-5 pr-14 pb-3 text-left">
          <DialogTitle className="font-heading text-xl">Mis tarjetas</DialogTitle>
          <DialogDescription className="text-base">Tocá tus bancos y ves los precios con tu descuento. No pedimos ningún número.</DialogDescription>
        </DialogHeader>
        <Button variant="ghost" size="icon" className="absolute top-3 right-3" aria-label="Cerrar" onClick={() => onClose(false)}>
          <X aria-hidden="true" />
        </Button>

        <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain px-5 py-1" aria-label="Bancos y tarjetas">
          {CARD_BANKS.map((bank) => {
            const chosen = hasBank(book, bank);
            return (
              <li key={bank.id} className={cn('rounded-xl border transition-colors', chosen ? 'border-primary bg-primary/5' : 'border-border')}>
                <button
                  type="button"
                  aria-pressed={chosen}
                  onClick={() => cardStore.set(tapBank(cardStore.get(), bank, Date.now()))}
                  className={cn('flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left font-semibold', !chosen && 'hover:bg-muted', FOCUS)}
                >
                  <span
                    className={cn(
                      'flex size-6 shrink-0 items-center justify-center rounded-md border',
                      chosen ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-card',
                    )}
                    aria-hidden="true"
                  >
                    {chosen ? <Check className="size-4" /> : null}
                  </span>
                  {bank.name}
                </button>
                {chosen && bank.cards.length > 0 ? <BankCards book={book} bank={bank} /> : null}
              </li>
            );
          })}
        </ul>

        <div className="shrink-0 space-y-2 border-t border-border px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <Button size="lg" className="w-full" onClick={() => onClose(false)}>
            Listo
          </Button>
          <Kept
            any={any}
            onSignIn={() => {
              onClose(false);
              void askSignIn({ reason: 'cards' });
            }}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
