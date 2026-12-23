'use client';

import { Bike, CircleAlert, CircleX, MapPin, MessageCircleQuestion } from 'lucide-react';
import Link from 'next/link';
import { useAddressUi } from '@/components/address/address-provider';
import { useAddressBook } from '@/components/address/address-store';
import { Button } from '@/components/ui/button';
import { DELIVERY_RADIUS_KM } from '@/lib/addresses';
import { distance } from '@/lib/format';
import { bestServed, countReaches, reachSummary, type TopReach } from '@/lib/tops/reach';
import type { TopPoint } from '@/lib/tops/schema';
import { cn } from '@/lib/utils';

/** Whether each business of a ranking delivers to the visitor's address, worked out here: the address never leaves the browser. */

const LOOK: Record<TopReach, { icon: typeof Bike; label: string; tone: string }> = {
  likely: { icon: Bike, label: 'Envío probable', tone: 'font-semibold text-primary' },
  edge: { icon: CircleAlert, label: 'En el límite', tone: 'text-foreground' },
  ask: { icon: MessageCircleQuestion, label: 'Consultar envío', tone: 'text-muted-foreground' },
  far: { icon: CircleX, label: 'Queda lejos', tone: 'text-muted-foreground' },
};

/** Fewer places than this and the ranking is about packaged brands: there is nothing to deliver. */
const MIN_PLACES = 3;

/** Above the board: the address in use and how many deliver there, or a way to add one. */
export function TopReachBar({ places }: { places: readonly (readonly TopPoint[])[] }) {
  const { selected } = useAddressBook();
  const { openAddresses } = useAddressUi();
  if (places.length < MIN_PLACES) return null;
  const summary = selected ? reachSummary(countReaches(places, selected)) : null;
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="min-w-0 flex-1 basis-64" aria-live="polite">
        {selected ? (
          <>
            <p className="tabular text-pretty">
              <strong>Envío a {selected.label}:</strong> {summary ?? 'ninguno queda cerca'}.
            </p>
            <p className="text-sm text-pretty text-muted-foreground">
              Estimado por distancia, hasta {DELIVERY_RADIUS_KM} km del local. Cada uno elige su zona: confirmalo al pedir.
            </p>
          </>
        ) : (
          <p className="text-pretty">¿Cuáles llegan a tu casa? Agregá tu dirección y lo ves en cada local.</p>
        )}
      </div>
      <Button type="button" variant="outline" onClick={() => openAddresses({ adding: !selected })} aria-haspopup="dialog">
        <MapPin className="text-ember" aria-hidden="true" />
        {selected ? 'Cambiar dirección' : 'Agregar mi dirección'}
      </Button>
    </div>
  );
}

/** Under a name of the board. A phone has room for the words only: the distance is on the card below. */
export function TileReach({ points }: { points: readonly TopPoint[] }) {
  const { selected } = useAddressBook();
  const best = selected && bestServed(points, selected);
  if (!best) return null;
  const { icon: Icon, label, tone } = LOOK[best.reach];
  return (
    <span data-reach={best.reach} className={cn('mt-0.5 flex items-start gap-1 text-xs leading-tight', tone)}>
      <Icon className="size-3.5 shrink-0 max-sm:hidden" aria-hidden="true" />
      <span className="tabular min-w-0">
        {label}
        <span className="whitespace-nowrap max-sm:hidden"> · {distance(best.meters)}</span>
      </span>
    </span>
  );
}

/** On a card: the same, with the way to the place that is near. */
export function CardReach({ points }: { points: readonly TopPoint[] }) {
  const { selected } = useAddressBook();
  const best = selected && bestServed(points, selected);
  if (!selected || !best) return null;
  const { icon: Icon, label, tone } = LOOK[best.reach];
  return (
    <p className="mt-1 flex items-start gap-1.5 text-sm">
      <Icon className={cn('mt-0.5 size-4 shrink-0', tone)} aria-hidden="true" />
      <span className="min-w-0">
        <span className={tone}>{label}</span> ·{' '}
        <Link href={best.href} className="tabular text-muted-foreground underline underline-offset-4 hover:text-foreground">
          su local a {distance(best.meters)} de {selected.label}
        </Link>
      </span>
    </p>
  );
}
