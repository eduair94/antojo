'use client';

import { useCallback, useEffect, useState } from 'react';
import { track } from './analytics';

export type Locate = 'idle' | 'locating' | 'denied';

/** How long "we could not use your location" stays on the screen. */
const NOTE_MS = 8000;

/** Asks the browser where the visitor is, for a map. Nothing is stored, and analytics only learn whether it worked. */
export function useLocate(onPoint: (point: { lat: number; lng: number }) => void): { state: Locate; locate: () => void } {
  const [state, setState] = useState<Locate>('idle');

  // The note goes away by itself.
  useEffect(() => {
    if (state !== 'denied') return;
    const timer = setTimeout(() => setState('idle'), NOTE_MS);
    return () => clearTimeout(timer);
  }, [state]);

  const locate = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setState('denied');
      track({ name: 'locate', params: { result: 'unsupported' } });
      return;
    }
    setState('locating');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setState('idle');
        track({ name: 'locate', params: { result: 'granted' } });
        onPoint({ lat: coords.latitude, lng: coords.longitude });
      },
      () => {
        setState('denied');
        track({ name: 'locate', params: { result: 'denied' } });
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 },
    );
  }, [onPoint]);

  return { state, locate };
}
