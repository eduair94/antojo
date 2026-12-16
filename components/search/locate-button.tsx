'use client';

import { LocateFixed, LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { track } from '@/lib/analytics';

type State = 'idle' | 'locating' | 'denied' | 'unsupported';

const MESSAGES: Record<State, string> = {
  idle: 'Usar mi ubicación',
  locating: 'Buscando tu ubicación…',
  denied: 'No pudimos usar tu ubicación. Elegí un barrio.',
  unsupported: 'Tu navegador no comparte la ubicación. Elegí un barrio.',
};

/**
 * Asks the browser for the visitor's position and submits the surrounding
 * form with lat/lng instead of a barrio. Nothing is stored; the point only
 * travels in the URL of this one search and is stripped from analytics.
 */
export function LocateButton({ className }: { className?: string }) {
  const [state, setState] = useState<State>('idle');

  function locate(event: React.MouseEvent<HTMLButtonElement>) {
    const form = event.currentTarget.form;
    if (!form) return;
    if (!('geolocation' in navigator)) {
      setState('unsupported');
      track({ name: 'locate', params: { result: 'unsupported' } });
      return;
    }
    setState('locating');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        track({ name: 'locate', params: { result: 'granted' } });
        for (const [name, value] of [
          ['lat', position.coords.latitude.toFixed(5)],
          ['lng', position.coords.longitude.toFixed(5)],
        ]) {
          const existing = form.elements.namedItem(name);
          const input = existing instanceof HTMLInputElement ? existing : Object.assign(document.createElement('input'), { type: 'hidden', name });
          input.value = value;
          if (!input.isConnected) form.append(input);
        }
        // The device's position is not a saved delivery address.
        const delivery = form.elements.namedItem('envio');
        if (delivery instanceof HTMLInputElement) delivery.remove();
        const zone = form.elements.namedItem('zona');
        if (zone instanceof HTMLSelectElement) zone.disabled = true;
        form.requestSubmit();
      },
      () => {
        setState('denied');
        track({ name: 'locate', params: { result: 'denied' } });
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 },
    );
  }

  return (
    <div className={className}>
      <Button type="button" variant="outline" onClick={locate} disabled={state === 'locating'} className="w-full">
        {state === 'locating' ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <LocateFixed aria-hidden="true" />}
        {state === 'locating' ? MESSAGES.locating : MESSAGES.idle}
      </Button>
      <p role="status" className="mt-1 text-xs text-muted-foreground empty:hidden">
        {state === 'denied' || state === 'unsupported' ? MESSAGES[state] : ''}
      </p>
    </div>
  );
}
