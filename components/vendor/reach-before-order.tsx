'use client';

import { ChevronRight, MapPin } from 'lucide-react';
import { PlaceReachNote, usePlaceReach, type ReachPoint } from '@/components/order/place-reach';

/** Above the order buttons of a place's page: whether it is near the visitor's address, or the way to find out (the check with its map is further down). */
export function ReachBeforeOrder({ place, checkHref }: { place: ReachPoint; checkHref: string }) {
  const served = usePlaceReach(place);
  if (served) return <PlaceReachNote served={served} className="mt-4" />;
  return (
    <a
      href={checkHref}
      className="mt-4 flex min-h-11 items-center gap-2 rounded-xl border border-gilt/60 bg-gilt/10 px-3 py-2 font-medium transition-colors hover:bg-gilt/20 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <MapPin className="size-5 shrink-0 text-ember" aria-hidden="true" />
      <span className="min-w-0 flex-1">{place.delivers === false ? '¿Te queda cerca? Fijate antes de llamar' : '¿Llega a tu casa? Fijate antes de llamar'}</span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    </a>
  );
}
