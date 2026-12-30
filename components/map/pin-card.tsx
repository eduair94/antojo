'use client';

import { Bike, Phone, PhoneOff, SearchX, ShoppingBag, Star, Store, UtensilsCrossed } from 'lucide-react';
import Link from 'next/link';
import { DietTags } from '@/components/dish/diet-tags';
import { distance, price, thumbnail } from '@/lib/format';
import type { MapPin } from '@/lib/map';
import { NO_PHONE_LABEL } from '@/lib/phone-search';
import { cn } from '@/lib/utils';

export type OpenAnswer = boolean | null | undefined;

function Fact({ icon: Icon, children }: { icon: typeof Bike; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1">
      <Icon className="size-3.5" aria-hidden="true" />
      {children}
    </span>
  );
}

/**
 * One place on the map: what it sells of the dish and for how much (or, shown
 * for itself, what kind of place it is and whether it has a menu here), how
 * far, how it hands food over, and whether it is open (when the hours were read).
 * The whole card links to the place's page.
 */
export function PinCard({
  pin,
  open,
  selected = false,
  onHover,
  onOpen,
  className,
}: {
  pin: MapPin;
  open?: OpenAnswer;
  selected?: boolean;
  onHover?: (id: string | null) => void;
  onOpen?: () => void;
  className?: string;
}) {
  const away = distance(pin.distance);
  return (
    <Link
      href={pin.href}
      onClick={onOpen}
      onMouseEnter={onHover ? () => onHover(pin.id) : undefined}
      onMouseLeave={onHover ? () => onHover(null) : undefined}
      onFocus={onHover ? () => onHover(pin.id) : undefined}
      onBlur={onHover ? () => onHover(null) : undefined}
      aria-current={selected ? 'true' : undefined}
      className={cn(
        'flex gap-3 rounded-xl border bg-card p-3 text-left transition-colors hover:border-primary/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
        selected ? 'border-ember ring-1 ring-ember' : 'border-border',
        className,
      )}
    >
      <span className="size-14 shrink-0 overflow-hidden rounded-lg bg-muted">
        {pin.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={thumbnail(pin.image, 56)} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" />
        ) : (
          <Store className="m-auto mt-4 size-6 text-muted-foreground" aria-hidden="true" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate font-heading font-semibold">{pin.name}</span>
          {pin.price != null ? <span className="shrink-0 font-semibold tabular-nums">{price(pin.price)}</span> : null}
        </span>
        <span className="block truncate text-sm text-muted-foreground">{pin.product}</span>
        <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {away ? <span className="tabular-nums">a {away}</span> : null}
          {pin.rating ? <Fact icon={Star}>{pin.rating.toFixed(1)}</Fact> : null}
          <DietTags line={pin} />
          {open === true ? <span className="font-medium text-primary">Abierto</span> : open === false ? <span>Cerrado</span> : null}
          {pin.delivery ? <Fact icon={Bike}>Delivery</Fact> : null}
          {pin.pickup ? <Fact icon={ShoppingBag}>Retiro</Fact> : null}
          {pin.direct ? <Fact icon={Phone}>Pedido directo</Fact> : pin.noPhone ? <Fact icon={PhoneOff}>{NO_PHONE_LABEL}</Fact> : null}
          {pin.discount ? <span className="rounded-full bg-ember px-2 py-0.5 font-medium text-ember-foreground">-{Math.round(pin.discount)} %</span> : null}
          {pin.source === 'carta' ? <span>Carta del local</span> : null}
          {pin.source === 'lugar' ? (
            pin.hasMenu ? (
              <span className="inline-flex items-center gap-1 font-medium text-primary">
                <UtensilsCrossed className="size-3.5" aria-hidden="true" />
                Carta con precios
              </span>
            ) : (
              <Fact icon={SearchX}>Sin carta todavía</Fact>
            )
          ) : null}
          {pin.appPrice && pin.price != null ? (
            <span className="tabular-nums">
              En su carta · <span className="font-medium text-primary">{price(pin.appPrice - pin.price)} menos</span> que en PedidosYa ({price(pin.appPrice)})
            </span>
          ) : null}
        </span>
      </span>
    </Link>
  );
}
