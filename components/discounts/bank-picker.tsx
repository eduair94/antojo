'use client';

import { Check } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cardStore, useCardBook } from '@/components/cards/cards-store';
import { openCards } from '@/components/cards/open';
import { CollapsibleRow } from '@/components/layout/collapsible-row';
import { pillClass } from '@/components/search/pill';
import { CARD_BANKS, hasBank, tapBank } from '@/lib/my-cards';

/**
 * "¿Con qué pagás?": the visitor's banks, one tap each and the list answers at
 * once. It is "Mis tarjetas" itself (the same store), with the card of each
 * bank one step further, in its dialog. One line in every state, so the page
 * does not move when the saved ones arrive.
 */
export function BankPicker() {
  const book = useCardBook();
  const any = book.items.length > 0;
  const [order, setOrder] = useState(CARD_BANKS);

  // The saved ones first, where they are seen; once, or the pills would jump under the finger.
  useEffect(() => {
    const saved = cardStore.get();
    setOrder([...CARD_BANKS].sort((a, b) => Number(hasBank(saved, b)) - Number(hasBank(saved, a))));
  }, []);

  return (
    // Which cards somebody has is never recorded.
    <section aria-labelledby="mis-bancos" data-clarity-mask="true" className="min-w-0">
      <div className="flex h-10 items-center justify-between gap-3">
        <h2 id="mis-bancos" className="text-base font-bold">
          ¿Con qué pagás?
        </h2>
        {any ? (
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => openCards({ source: 'discounts' })}
            className="inline-flex h-10 items-center rounded-md text-sm font-medium underline underline-offset-4 outline-none hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            Elegir la tarjeta exacta
          </button>
        ) : (
          <p className="text-sm text-muted-foreground">Tocá tus bancos</p>
        )}
      </div>
      <CollapsibleRow as="div" role="group" label="Bancos" overlay>
        {order.map((bank) => {
          const on = hasBank(book, bank);
          return (
            <button key={bank.id} type="button" aria-pressed={on} onClick={() => cardStore.set(tapBank(cardStore.get(), bank, Date.now()))} className={pillClass(on)}>
              {on ? <Check className="size-4" aria-hidden="true" /> : null}
              {bank.name}
            </button>
          );
        })}
      </CollapsibleRow>
    </section>
  );
}
