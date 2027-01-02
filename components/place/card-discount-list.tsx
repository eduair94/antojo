'use client';

import { CreditCard } from 'lucide-react';
import type { ReactNode } from 'react';
import { useMyCards } from '@/components/cards/cards-store';
import { byConditions, cardLabel, type BankDiscounts, type CardSummary } from '@/lib/card-offers';
import { myLabel, splitByCards } from '@/lib/my-cards';
import { cn } from '@/lib/utils';

const PANEL = 'flex flex-col rounded-2xl border border-border bg-card p-5';

/** "25 % con Itaú" when one of the visitor's cards has a discount there, else the best of any. */
export function CardWords({ summary }: { summary: CardSummary }) {
  return <span data-clarity-mask="true">{myLabel(summary.deals, useMyCards()) ?? cardLabel(summary)}</span>;
}

function BankPanel({ discounts: { bank, offers }, mine = false }: { discounts: BankDiscounts; mine?: boolean }) {
  return (
    <div className={cn(PANEL, mine && 'border-primary bg-primary/5')} data-clarity-mask={mine ? 'true' : undefined}>
      <h3 className="flex flex-wrap items-center gap-x-2 gap-y-1 font-heading text-lg font-bold">
        <CreditCard className="size-5 shrink-0 text-primary" aria-hidden="true" />
        {bank}
        {mine ? <span className="rounded-full bg-primary px-2.5 py-0.5 font-sans text-xs font-medium text-primary-foreground">Con tus tarjetas</span> : null}
      </h3>
      <div className="mt-3 space-y-4">
        {byConditions(offers).map(({ conditions, offers: grouped }) => (
          <div key={conditions}>
            <ul className="space-y-1.5">
              {grouped.map(({ label, text }) => (
                <li key={`${label}-${text}`} className={cn(label && 'grid grid-cols-[4rem_minmax(0,1fr)] items-baseline gap-x-3')}>
                  {label ? <strong className="tabular text-lg leading-tight">{label}</strong> : null}
                  <span>{text || 'Con sus tarjetas'}</span>
                </li>
              ))}
            </ul>
            {conditions ? <p className="mt-1.5 text-sm text-muted-foreground">{conditions}</p> : null}
          </div>
        ))}
      </div>
    </div>
  );
}

/** The discounts of a place by bank, those of the visitor's cards first; `children` is the panel that closes the grid. */
export function CardDiscountList({ banks, children }: { banks: BankDiscounts[]; children: ReactNode }) {
  const { mine, others } = splitByCards(banks, useMyCards());
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {mine.map((discounts) => (
        <BankPanel key={`mine-${discounts.id}`} discounts={discounts} mine />
      ))}
      {others.map((discounts) => (
        <BankPanel key={discounts.id} discounts={discounts} />
      ))}
      {/* Beside the last bank; with an even number of them, a row of its own instead of half an empty one. */}
      <div className={cn(PANEL, (mine.length + others.length) % 2 === 0 && 'md:col-span-2')}>{children}</div>
    </div>
  );
}
