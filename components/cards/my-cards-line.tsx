'use client';

import { CreditCard } from 'lucide-react';
import type { ReactNode } from 'react';
import { AskLine } from '@/components/layout/ask-line';
import { Button } from '@/components/ui/button';
import type { CardsSource } from '@/lib/analytics';
import { bankList } from '@/lib/card-offers';
import { chosenBanks } from '@/lib/my-cards';
import { cn } from '@/lib/utils';
import { useMyCards } from './cards-store';
import { openCards } from './open';

/**
 * Above a list whose prices and order count the visitor's cards: which ones
 * they are, or the invitation to say so. `children`: what the list adds once there are some.
 */
export function MyCardsLine({ source, className, children }: { source: CardsSource; className?: string; children?: ReactNode }) {
  const banks = chosenBanks(useMyCards());
  const any = banks.length > 0;
  return (
    <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-border bg-card px-4 py-2', className)}>
      <p className={cn('flex min-w-0 flex-1 items-start gap-2 text-sm', any ? 'basis-44' : 'basis-56')}>
        <CreditCard className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
        {any ? (
          <span>
            Precios con{' '}
            <strong data-clarity-mask="true" className="font-semibold">
              {bankList(banks.map(({ name }) => name))}
            </strong>
            . <span className="text-muted-foreground">Suelen valer al pagar en el local.</span>
          </span>
        ) : (
          <span>¿Pagás con tarjeta? Elegí la tuya y mirá el precio con descuento.</span>
        )}
      </p>
      {any ? children : null}
      <Button variant={any ? 'ghost' : 'outline'} aria-haspopup="dialog" onClick={() => openCards({ source })}>
        {any ? 'Cambiar' : 'Elegir mis tarjetas'}
      </Button>
    </div>
  );
}

/** The same invitation in one line, above a list that should start on the first screen. */
export function AskCards({ source, half, className }: { source: CardsSource; half?: boolean; className?: string }) {
  return (
    <AskLine icon={<CreditCard className="text-primary" aria-hidden="true" />} title="Mis tarjetas" half={half} onClick={() => openCards({ source })} className={className}>
      Elegilas y mirá tu descuento
    </AskLine>
  );
}

/** "Mis tarjetas" as a plain button (the phone menu, the account, the filters). */
export function MyCardsButton({ source, className, openVia }: { source: CardsSource; className?: string; openVia?: (open: () => void) => void }) {
  const banks = chosenBanks(useMyCards());
  const open = () => openCards({ source });
  return (
    <Button variant="outline" className={cn('w-full justify-start', className)} aria-haspopup="dialog" onClick={() => (openVia ? openVia(open) : open())}>
      <CreditCard aria-hidden="true" />
      <span className="min-w-0 truncate" data-clarity-mask={banks.length > 0 ? 'true' : undefined}>
        {banks.length > 0 ? `Mis tarjetas: ${bankList(banks.map(({ name }) => name))}` : 'Elegir mis tarjetas'}
      </span>
    </Button>
  );
}
