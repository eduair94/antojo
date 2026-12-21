'use client';

import { useEffect, useRef } from 'react';

const MARK = 'antojoOverlay';

/**
 * Back (the browser button or a phone's back gesture) closes an open overlay
 * instead of leaving the page, as on the delivery apps. Opening adds one
 * history entry with the same URL; Back pops it and `close` runs. Closing
 * from the overlay itself (its button, Escape) removes that entry again, so
 * the next Back leaves the page as usual. The entry keeps the router's own
 * state, so Next.js sees the same page on both entries.
 *
 * Removing the entry waits a tick: an effect that runs again at once (React's
 * StrictMode in development, or closing and reopening in one go) keeps the
 * entry it already has instead of popping it and closing itself.
 */
export function useOverlayBack(open: boolean, close: () => void) {
  const closeRef = useRef(close);
  const pendingBack = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    closeRef.current = close;
  });

  useEffect(() => {
    if (!open) return;
    if (pendingBack.current) {
      clearTimeout(pendingBack.current);
      pendingBack.current = null;
    } else {
      window.history.pushState({ ...(window.history.state ?? {}), [MARK]: true }, '');
    }
    let popped = false;
    const onPopState = () => {
      popped = true;
      closeRef.current();
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      // Closed from inside the overlay: take back the entry it added.
      if (popped || !window.history.state?.[MARK]) return;
      pendingBack.current = setTimeout(() => {
        pendingBack.current = null;
        if (window.history.state?.[MARK]) window.history.back();
      }, 0);
    };
  }, [open]);
}
