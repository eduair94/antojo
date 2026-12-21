import { ShoppingBag, Store, Truck } from 'lucide-react';
import type { ReactNode } from 'react';
import type { DirectOrder as DirectOrderInfo } from '@/lib/contacts';
import type { DeliveryArea, Handover } from '@/lib/delivery';
import type { WeeklyHours } from '@/lib/opening';
import type { PhoneSearch } from '@/lib/phone-search';
import { cn } from '@/lib/utils';
import { DeliveryCheck } from './delivery-check';
import { DirectOrder } from './direct-order';
import { OpenNow } from './open-now';
import { PhoneSearchNote } from './phone-search-note';

/** Id of the week's opening hours on a vendor page; the open-now badge links to it. */
export const HOURS_ID = 'horario';

function Fact({ icon, children, muted = false }: { icon: ReactNode; children: ReactNode; muted?: boolean }) {
  return (
    <li className={cn('inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-background px-3 text-sm font-medium', muted && 'text-muted-foreground')}>
      {icon}
      {children}
    </li>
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

      {handover ? (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Formas de entrega">
          {handover.delivery ? (
            <Fact icon={<Truck className="size-4 text-primary" aria-hidden="true" />}>Envío a domicilio</Fact>
          ) : (
            <Fact muted icon={<Truck className="size-4" aria-hidden="true" />}>
              Sin envío a domicilio
            </Fact>
          )}
          {handover.pickup ? <Fact icon={<ShoppingBag className="size-4 text-primary" aria-hidden="true" />}>Retiro en el local</Fact> : null}
          {!handover.delivery && !handover.pickup ? <Fact icon={<Store className="size-4" aria-hidden="true" />}>Consumo en el local</Fact> : null}
        </ul>
      ) : null}

      {actions ? <div className="mt-4 flex flex-wrap gap-2">{actions}</div> : null}
      <DirectOrder vendorId={contactId} order={order} headingLevel={3} />
      <PhoneSearchNote search={phoneSearch} />

      {point ? (
        <div className="mt-6 border-t border-border pt-5">
          <h3 className="mb-3 font-heading text-lg font-bold">{handover?.delivery === false ? 'Dónde queda' : '¿Llega a tu dirección?'}</h3>
          <DeliveryCheck name={name} place={point} area={area} delivers={handover?.delivery ?? null} />
        </div>
      ) : null}
    </section>
  );
}
