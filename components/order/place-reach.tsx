'use client';

import { Bike, CircleAlert, MessageCircleQuestion, ShoppingBag, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { useAddressBook } from '@/components/address/address-store';
import { placeReach, reachCopy, type PlaceReach } from '@/lib/delivery';
import { distance } from '@/lib/format';
import { cn } from '@/lib/utils';

export interface ReachPoint {
  lat: number;
  lng: number;
  /** Null when no source says whether it delivers. */
  delivers: boolean | null;
}

const LOOK: Record<PlaceReach, { icon: typeof Bike; tone: string; box: string }> = {
  likely: { icon: Bike, tone: 'text-primary', box: 'border-primary/30 bg-primary/5' },
  edge: { icon: CircleAlert, tone: 'text-foreground', box: 'border-gilt/60 bg-gilt/10' },
  ask: { icon: MessageCircleQuestion, tone: 'text-foreground', box: 'border-gilt/60 bg-gilt/10' },
  pickup: { icon: ShoppingBag, tone: 'text-ember', box: 'border-ember/40 bg-ember/5' },
  far: { icon: TriangleAlert, tone: 'text-ember', box: 'border-ember/40 bg-ember/5' },
};

/** How a place serves the visitor's address, worked out here (the address never leaves the browser); null without an address or a point. */
export function usePlaceReach(place: ReachPoint | null): { reach: PlaceReach; meters: number; label: string } | null {
  const { selected } = useAddressBook();
  return place && selected ? { ...placeReach(place, selected), label: selected.label } : null;
}

/** What to know before calling a place, right above its order buttons: near, far, or a question to ask first. `children`: a way out when it is far. */
export function PlaceReachNote({ served, className, children }: { served: { reach: PlaceReach; meters: number; label: string }; className?: string; children?: ReactNode }) {
  const { icon: Icon, tone, box } = LOOK[served.reach];
  const { title, detail } = reachCopy(served.reach, served.label, distance(served.meters) ?? '');
  return (
    <div data-reach={served.reach} className={cn('flex items-start gap-2.5 rounded-xl border px-3 py-2.5', box, className)}>
      <Icon className={cn('mt-0.5 size-5 shrink-0', tone)} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className={cn('tabular leading-snug font-semibold', tone)}>{title}</p>
        <p className="text-sm text-pretty text-muted-foreground">{detail}</p>
        {children}
      </div>
    </div>
  );
}
