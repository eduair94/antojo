'use client';

import { GoLink } from '@/components/preview/go-link';
import { bankList, daysText, type CardSummary } from '@/lib/card-offers';
import { dealNumber, myDeals } from '@/lib/my-cards';
import { useMyCards } from './cards-store';
import { openCards } from './open';

const LINK = 'inline-flex min-h-10 items-center font-medium text-foreground underline underline-offset-2';

/** In the quick view: what the visitor's cards get at the place, with its days and limit; without cards, whose discounts there are and the way to choose. */
export function MyDealsNote({ summary, href, onGo }: { summary: CardSummary; href: string; onGo: (leaves: boolean) => void }) {
  const ids = useMyCards();
  const mine = myDeals(summary.deals, ids).slice(0, 3);
  return (
    <div className="min-w-0">
      {mine.length > 0 ? (
        <ul data-clarity-mask="true">
          {mine.map((deal) => (
            <li key={`${deal.bank}-${deal.label}-${deal.kind}-${deal.days}-${deal.cap}`}>
              <strong className="font-semibold text-foreground">
                {dealNumber(deal)} con {deal.bankName}
              </strong>
              : {[deal.daysKnown ? daysText(deal.days) : 'preguntá qué días', deal.cap].filter(Boolean).join(' · ')}
            </li>
          ))}
        </ul>
      ) : ids.size > 0 ? (
        <p>Tus tarjetas no tienen descuento acá. Lo dan {bankList(summary.banks)}.</p>
      ) : (
        <p>Hay descuento con tarjetas de {bankList(summary.banks)}.</p>
      )}
      <p>{summary.ask ? 'Lo publican para otros locales de esta cadena: preguntá si vale en este.' : 'Suele valer al pagar en el local.'}</p>
      <div className="flex flex-wrap gap-x-4">
        {ids.size === 0 ? (
          <button type="button" aria-haspopup="dialog" onClick={() => openCards({ source: 'quick_view' })} className={LINK}>
            Elegir mis tarjetas
          </button>
        ) : null}
        <GoLink href={href} onGo={onGo} className={LINK}>
          Ver con qué tarjetas
        </GoLink>
      </div>
    </div>
  );
}
