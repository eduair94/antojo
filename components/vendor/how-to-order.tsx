import { ChevronRight, ShoppingBag, Store, Truck } from 'lucide-react';
import type { ReactNode } from 'react';
import { TrackLink } from '@/components/analytics/track-link';
import type { DirectOrder as DirectOrderInfo } from '@/lib/contacts';
import { directionsUrl, type DeliveryArea, type Handover } from '@/lib/delivery';
import type { WeeklyHours } from '@/lib/opening';
import type { PhoneSearch } from '@/lib/phone-search';
import { cn } from '@/lib/utils';
import { DeliveryCheck } from './delivery-check';
import { ReachBeforeOrder } from './reach-before-order';
import { DirectOrder } from './direct-order';
import { OpenNow } from './open-now';
import { PhoneSearchNote } from './phone-search-note';

/** Id of the week's opening hours on a vendor page; the open-now badge links to it. */
export const HOURS_ID = 'horario';

/** Id of the delivery check, where "Envío a domicilio" leads. */
const CHECK_ID = 'llega';

const WAY = 'inline-flex h-10 items-center gap-2 text-sm font-medium';
/** A way to get the food that leads somewhere looks like the button it is; one that does not is plain text. */
const WAY_LINK = cn(
  WAY,
  'rounded-xl border border-border bg-background pr-2 pl-3 transition-colors hover:border-primary/40 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
);

/**
 * How the food gets to you. People tap these expecting the next step
 * (Clarity, 2026-12-24: 3 of the 27 visits from Google to a place's page, one
 * with 7 taps in a row on "Envío a domicilio"), so delivery goes to the check
 * of your address and pickup to the directions.
 */
function HandoverWays({ handover, point, contactId }: { handover: Handover; point: { lat: number; lng: number } | null; contactId: string }) {
  const { delivery, pickup } = handover;
  const chevron = <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />;
  const truck = <Truck className={cn('size-4', delivery && 'text-primary')} aria-hidden="true" />;
  const bag = <ShoppingBag className="size-4 text-primary" aria-hidden="true" />;
  return (
    <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-2" aria-label="Formas de entrega">
      <li>
        {delivery && point ? (
          <a href={`#${CHECK_ID}`} className={WAY_LINK}>
            {truck}
            Envío a domicilio
            <span className="sr-only">: ver si llega a tu dirección</span>
            {chevron}
          </a>
        ) : (
          <span className={cn(WAY, !delivery && 'text-muted-foreground')}>
            {truck}
            {delivery ? 'Envío a domicilio' : 'Sin envío a domicilio'}
          </span>
        )}
      </li>
      {pickup ? (
        <li>
          {point ? (
            <TrackLink
              href={directionsUrl(point)}
              target="_blank"
              rel="nofollow noopener"
              event={{ name: 'outbound_place', params: { place_id: contactId, target: 'maps' } }}
              className={WAY_LINK}
            >
              {bag}
              Retiro en el local
              <span className="sr-only">: cómo llegar en Google Maps (se abre en otra pestaña)</span>
              {chevron}
            </TrackLink>
          ) : (
            <span className={WAY}>
              {bag}
              Retiro en el local
            </span>
          )}
        </li>
      ) : null}
      {!delivery && !pickup ? (
        <li className={WAY}>
          <Store className="size-4" aria-hidden="true" />
          Consumo en el local
        </li>
      ) : null}
    </ul>
  );
}

/**
 * Everything a visitor needs to order from one place, in one card: open or
 * closed right now, delivery and pickup, the order buttons (delivery app,
 * phone, WhatsApp, web, Instagram), a note when Google Maps was searched and
 * has no phone for it, and whether it reaches their address, on a map. Used by a catalog branch (/local) and a Google Maps place (/restaurante).
 */
export function HowToOrder({
  contactId,
  name,
  point,
  hours,
  hoursHref,
  handover,
  area,
  order,
  phoneSearch = null,
  actions,
}: {
  /** Id for the contact analytics events. */
  contactId: string;
  name: string;
  point: { lat: number; lng: number } | null;
  hours: WeeklyHours | null;
  /** Where the page lists the whole week's hours, so the open-now badge can take you there. */
  hoursHref?: string;
  handover: Handover | null;
  area: DeliveryArea | null;
  order: DirectOrderInfo;
  /** Google Maps was searched and has no phone for the place (lib/contacts.ts `phoneSearch`). */
  phoneSearch?: PhoneSearch | null;
  /** Order buttons that come first (delivery app, online ordering links). */
  actions?: ReactNode;
}) {
  return (
    <section aria-labelledby="como-pedir" className="mb-10 rounded-2xl border border-border bg-card p-5 sm:p-6">
      <h2 id="como-pedir" className="font-heading text-xl font-bold">
        Cómo pedir
      </h2>
      <OpenNow hours={hours} hoursHref={hoursHref} className="mt-3" />

      {handover ? <HandoverWays handover={handover} point={point} contactId={contactId} /> : null}

      {point ? <ReachBeforeOrder place={{ ...point, delivers: handover?.delivery ?? null }} checkHref={`#${CHECK_ID}`} /> : null}
      {actions ? <div className="mt-4 flex flex-wrap gap-2">{actions}</div> : null}
      <DirectOrder vendorId={contactId} order={order} headingLevel={3} />
      <PhoneSearchNote search={phoneSearch} />

      {point ? (
        <div className="mt-6 border-t border-border pt-5">
          <h3 id={CHECK_ID} className="mb-3 scroll-mt-[calc(var(--header-h)+1rem)] font-heading text-lg font-bold">
            {handover?.delivery === false ? 'Dónde queda' : '¿Llega a tu dirección?'}
          </h3>
          <DeliveryCheck name={name} place={point} area={area} delivers={handover?.delivery ?? null} />
        </div>
      ) : null}
    </section>
  );
}
