'use client';

import { useState } from 'react';
import { LocateIcon } from './icons';

type State = 'idle' | 'locating' | 'denied' | 'unsupported';

/**
 * Asks the browser for the visitor's position and submits the search with
 * lat/lng instead of a barrio. Nothing is stored; the point only travels in
 * the URL of this one search.
 */
export function LocateButton() {
  const [state, setState] = useState<State>('idle');

  function locate(event: React.MouseEvent<HTMLButtonElement>) {
    const form = event.currentTarget.form;
    if (!form) return;
    if (!('geolocation' in navigator)) {
      setState('unsupported');
      return;
    }
    setState('locating');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        for (const [name, value] of [
          ['lat', position.coords.latitude.toFixed(5)],
          ['lng', position.coords.longitude.toFixed(5)],
        ]) {
          const input = document.createElement('input');
          input.type = 'hidden';
          input.name = name;
          input.value = value;
          form.append(input);
        }
        const zone = form.elements.namedItem('zona');
        if (zone instanceof HTMLSelectElement) zone.disabled = true;
        if (form.reportValidity()) form.requestSubmit();
        else setState('idle');
      },
      () => setState('denied'),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 },
    );
  }

  const label =
    state === 'locating'
      ? 'Buscando tu ubicación…'
      : state === 'denied'
        ? 'No pudimos usar tu ubicación; elegí un barrio'
        : state === 'unsupported'
          ? 'Tu navegador no comparte ubicación; elegí un barrio'
          : 'Usar mi ubicación';

  return (
    <button type="button" className="locate" onClick={locate} aria-label={label} title={label} data-state={state} disabled={state === 'locating'}>
      <LocateIcon size={18} />
    </button>
  );
}
