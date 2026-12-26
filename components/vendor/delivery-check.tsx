'use client';

import { CircleAlert, CircleCheck, CircleX, MapPin } from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { useAddressUi } from '@/components/address/address-provider';
import { useAddressBook } from '@/components/address/address-store';
import { Button } from '@/components/ui/button';
import { addressKind, deliveryParams } from '@/lib/addresses';
import { track } from '@/lib/analytics';
import { distanceMeters } from '@/lib/contact-match';
import { reach, verdictCopy, type DeliveryArea, type Reach } from '@/lib/delivery';
import { distance } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { MapPoint } from './delivery-map';

// The map never renders on the server: it needs the browser's canvas.
const DeliveryMap = dynamic(() => import('./delivery-map').then((module) => module.DeliveryMap), {
  ssr: false,
  loading: () => <div className="h-64 rounded-xl border border-border bg-muted sm:h-72" />,
});

const VERDICT_STYLE: Record<Reach, { icon: typeof CircleCheck; tone: string }> = {
  inside: { icon: CircleCheck, tone: 'text-primary' },
  edge: { icon: CircleAlert, tone: 'text-foreground' },
  outside: { icon: CircleX, tone: 'text-ember' },
};

/**
 * Whether the place delivers to the visitor's selected address, worked out in
 * the browser (the address never leaves it), with a map of the place and the
 * area it delivers to. Without an address it asks for one. `delivers`: true,
 * false, or null when no source says.
 */
export function DeliveryCheck({ name, place, area, delivers }: { name: string; place: MapPoint; area: DeliveryArea | null; delivers: boolean | null }) {
  const { selected } = useAddressBook();
  const { openAddresses } = useAddressUi();
  const showArea = delivers !== false && area ? area : null;
  const result = selected && showArea ? reach(showArea, selected) : null;
  const tracked = useRef<string | null>(null);

  useEffect(() => {
    if (!result || !selected) return;
    const key = `${selected.id}:${result.verdict}`;
    if (tracked.current === key) return;
    tracked.current = key;
    track({ name: 'delivery_check', params: { verdict: result.verdict, kind: addressKind(selected.label) } });
  }, [result, selected]);

  const address = selected ? { lat: selected.lat, lng: selected.lng } : null;
  const kilometres = showArea ? distance(showArea.radiusMeters) : null;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start">
      <div className="space-y-3" aria-live="polite">
        {delivers === false ? (
          <p className="text-pretty">
            <strong>No hace envíos.</strong> Pedí por teléfono y retiralo en el local.
          </p>
        ) : null}

        {result && selected ? (
          <Verdict verdict={result.verdict} label={selected.label} line={selected.line} meters={result.meters} estimated={showArea!.estimated} unsure={delivers == null} />
        ) : null}

        {!selected ? (
          <div className="space-y-2">
            <p className="text-pretty">
              {delivers === false ? '¿Querés saber a qué distancia te queda?' : '¿Llega a tu casa? Agregá tu dirección y te decimos si estás dentro de su zona de envío.'}
            </p>
            <Button type="button" variant="outline" onClick={() => openAddresses({ adding: true })} aria-haspopup="dialog">
              <MapPin className="text-ember" aria-hidden="true" />
              Agregar mi dirección
            </Button>
          </div>
        ) : (
          <div className="space-y-2">
            {!result ? (
              <p className="tabular" data-clarity-mask="true">
                Queda a {distance(distanceMeters(place, selected))} de {selected.label} ({selected.line}).
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" className="h-10" onClick={() => openAddresses()} aria-haspopup="dialog">
                Cambiar dirección
              </Button>
              {result?.verdict === 'outside' ? (
                <Button variant="outline" size="sm" className="h-10" asChild>
                  <Link href={`/buscar?${new URLSearchParams(deliveryParams(selected)).toString()}`}>Lugares que llegan a {selected.label}</Link>
                </Button>
              ) : null}
            </div>
          </div>
        )}

        {showArea ? (
          <p className="text-sm text-muted-foreground">
            {delivers == null ? 'No sabemos si hace envíos. ' : ''}
            {showArea.estimated
              ? `En el mapa, la zona aproximada${delivers == null ? ' si los hace' : ''}: ${kilometres} alrededor del local, la distancia a la que suelen enviar. Ni el local ni la app publican su zona exacta.`
              : `En el mapa, su zona de envío: hasta ${kilometres} del local.`}
          </p>
        ) : null}
      </div>

      <figure className="space-y-1.5">
        <DeliveryMap place={place} area={showArea} address={address} className="h-64 sm:h-72" />
        <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-3 rounded-full border-2 border-card bg-ember shadow" aria-hidden="true" />
            {name}
          </span>
          {address ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="size-3 rounded-full border-[3px] border-primary bg-card shadow" aria-hidden="true" />
              {selected!.label}
            </span>
          ) : null}
          {showArea ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="size-3 rounded-sm border border-dashed border-primary bg-primary/15" aria-hidden="true" />
              {showArea.estimated ? 'Zona aproximada de envío' : 'Zona de envío'}
            </span>
          ) : null}
        </figcaption>
      </figure>
    </div>
  );
}

function Verdict({ verdict, label, line, meters, estimated, unsure }: { verdict: Reach; label: string; line: string; meters: number; estimated: boolean; unsure: boolean }) {
  const style = VERDICT_STYLE[verdict];
  const copy = verdictCopy(verdict, label, { estimated, unsure });
  const Icon = style.icon;
  return (
    <div className="flex items-start gap-2.5">
      <Icon className={cn('mt-0.5 size-6 shrink-0', style.tone, verdict === 'edge' && 'text-gilt')} aria-hidden="true" />
      <div className="min-w-0">
        <p className={cn('font-heading text-lg leading-snug font-bold', style.tone)}>{copy.title}</p>
        <p className="tabular text-sm text-muted-foreground" data-clarity-mask="true">
          {line} · a {distance(meters)} del local
        </p>
        <p className="mt-1 text-pretty">{copy.detail}</p>
      </div>
    </div>
  );
}
