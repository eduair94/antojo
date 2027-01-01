import { CreditCard, ExternalLink } from 'lucide-react';
import { TrackLink } from '@/components/analytics/track-link';
import { SectionHeading } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { ALL_CARD_DISCOUNTS, bankList, byConditions, CARD_DISCOUNTS_ID, cardLabel, type CardSummary, type DiscountPlace } from '@/lib/card-discounts';
import { seen } from '@/lib/format';
import { cn } from '@/lib/utils';

/** "Hasta 25 % con Santander" in the place's header, leading to the section below. */
export function CardDiscountsLink({ summary }: { summary: CardSummary }) {
  return (
    <a
      href={`#${CARD_DISCOUNTS_ID}`}
      className="-my-2 inline-flex min-h-10 items-center gap-1.5 rounded-md font-medium underline underline-offset-4 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <CreditCard className="size-4 shrink-0 text-primary" aria-hidden="true" />
      {cardLabel(summary)}
    </a>
  );
}

const PANEL = 'flex flex-col rounded-2xl border border-border bg-card p-5';

/**
 * What each bank takes off when paying at a place with its cards
 * (lib/card-discounts.ts), with the days, the limit and the last day, and what
 * to check before paying. The data and the full conditions are Cambio Uruguay's.
 */
export function CardDiscounts({ place, readAt, name, from }: { place: DiscountPlace | null; readAt: string | null; name: string; from: 'local' | 'restaurante' }) {
  if (!place) return null;
  const { banks, page } = place;
  return (
    <section aria-labelledby={CARD_DISCOUNTS_ID} className="mb-10">
      <SectionHeading
        id={CARD_DISCOUNTS_ID}
        title="Descuentos con tarjeta"
        lede={`Lo que descuenta ${bankList(banks.map(({ bank }) => bank))} si pagás con su tarjeta en ${name.replace(/[\s.]+$/, '')}.`}
      />
      <div className="grid gap-4 md:grid-cols-2">
        {banks.map(({ bank, offers }) => (
          <div key={bank} className={PANEL}>
            <h3 className="flex items-center gap-2 font-heading text-lg font-bold">
              <CreditCard className="size-5 shrink-0 text-primary" aria-hidden="true" />
              {bank}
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
        ))}

        {/* Beside the last bank; with an even number of them, a row of its own instead of half an empty one. */}
        <div className={cn(PANEL, banks.length % 2 === 0 && 'md:col-span-2')}>
          <h3 className="font-heading text-lg font-bold">Antes de pagar</h3>
          <p className="mt-3">Estos descuentos suelen valer al pagar en el local. Si pedís por una app o por teléfono, preguntá antes si se aplican.</p>
          <p className="mt-2 text-sm text-muted-foreground">Los precios de esta página no los incluyen.</p>
          <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-4">
            {page ? (
              <Button variant="outline" asChild>
                <TrackLink href={page} target="_blank" rel="noopener" event={{ name: 'card_discounts', params: { from, target: 'place' } }}>
                  Ver las condiciones
                  <ExternalLink aria-hidden="true" />
                  <span className="sr-only">en Cambio Uruguay (se abre en otra pestaña)</span>
                </TrackLink>
              </Button>
            ) : null}
            <TrackLink
              href={ALL_CARD_DISCOUNTS}
              target="_blank"
              rel="noopener"
              className="inline-flex min-h-10 items-center text-sm font-medium underline underline-offset-4"
              event={{ name: 'card_discounts', params: { from, target: 'all' } }}
            >
              Todos los descuentos con tarjeta en Cambio Uruguay
              <span className="sr-only"> (se abre en otra pestaña)</span>
            </TrackLink>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Datos de Cambio Uruguay{readAt ? `, ${seen(readAt).replace('visto', 'leídos')}` : ''}.</p>
        </div>
      </div>
    </section>
  );
}
