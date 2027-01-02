import { CreditCard, ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { TrackLink } from '@/components/analytics/track-link';
import { MyCardsButton } from '@/components/cards/my-cards-line';
import { SectionHeading } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { ALL_CARD_DISCOUNTS, bankList, CARD_DISCOUNTS_ID, type CardSummary, type DiscountPlace } from '@/lib/card-offers';
import { CARD_PLACES_PATH } from '@/lib/card-places';
import { seen } from '@/lib/format';
import { CardDiscountList, CardWords } from './card-discount-list';

/** "Hasta 25 % con Santander" in the place's header, leading to the section below. */
export function CardDiscountsLink({ summary }: { summary: CardSummary }) {
  return (
    <a
      href={`#${CARD_DISCOUNTS_ID}`}
      className="-my-2 inline-flex min-h-10 items-center gap-1.5 rounded-md font-medium underline underline-offset-4 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <CreditCard className="size-4 shrink-0 text-primary" aria-hidden="true" />
      <CardWords summary={summary} />
    </a>
  );
}

/**
 * What each bank takes off when paying at a place with its cards
 * (lib/card-discounts.ts), with the days, the limit and the last day, and what
 * to check before paying. The data and the full conditions are Cambio Uruguay's.
 */
export function CardDiscounts({ place, readAt, name, from }: { place: DiscountPlace | null; readAt: string | null; name: string; from: 'local' | 'restaurante' }) {
  if (!place) return null;
  const { banks, page, otherBranches } = place;
  return (
    <section aria-labelledby={CARD_DISCOUNTS_ID} className="mb-10">
      <SectionHeading
        id={CARD_DISCOUNTS_ID}
        title="Descuentos con tarjeta"
        lede={`Lo que descuenta ${bankList(banks.map(({ bank }) => bank))} si pagás con su tarjeta en ${name.replace(/[\s.]+$/, '')}.`}
      />
      <CardDiscountList banks={banks}>
        <h3 className="font-heading text-lg font-bold">Antes de pagar</h3>
        <p className="mt-3">Estos descuentos suelen valer al pagar en el local. Si pedís por una app o por teléfono, preguntá antes si se aplican.</p>
        {otherBranches ? <p className="mt-2 font-medium">Se publican para otros locales de esta cadena: preguntá si valen en este.</p> : null}
        <p className="mt-2 text-sm text-muted-foreground">Los precios de esta página no los incluyen.</p>
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
          <MyCardsButton source="place" className="w-auto" />
          <Link href={CARD_PLACES_PATH} className="inline-flex min-h-10 items-center text-sm font-medium underline underline-offset-4">
            Otros lugares con descuento
          </Link>
        </div>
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
      </CardDiscountList>
    </section>
  );
}
