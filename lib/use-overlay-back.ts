'use client';

import { useEffect, useRef } from 'react';

const MARK = 'antojoOverlay';

/** How many overlays the current history entry has open. */
const depth = () => Number(window.history.state?.[MARK] ?? 0);

/** Whether some overlay is open over the page. */
export const overlayOpen = () => depth() > 0;

/**
 * Before a navigation that replaces the open overlay's own entry (the filters
 * applied from their sheet): the entry stops being the overlay's, so closing it
 * does not go back, which would cancel the navigation.
 */
export function releaseOverlay(): void {
  window.history.replaceState({ ...(window.history.state ?? {}), [MARK]: 0 }, '');
}

/**
 * Back (the browser button or a phone's back gesture) closes an open overlay
 * instead of leaving the page, as on the delivery apps. Opening adds one
 * history entry with the same URL; Back pops it and `close` runs. Closing
 * from the overlay itself (its button, Escape) removes that entry again, so
 * the next Back leaves the page as usual. The entry keeps the router's own
 * state, so Next.js sees the same page on both entries.
 *
 * An overlay may open a second step of its own (all the photos, then one of
 * them): each entry carries how many are open, so Back closes only the last.
 * When both close at once the inner one must take its entry back first: call
 * its hook before the outer one's.
 *
 * `page`: for an overlay that stays open while the page under it changes its
 * own URL (the full-screen map over the search results): what names that URL.
 * The new entry is then marked as this overlay's too, so Back still closes only
 * what is on top, and Back on the overlay itself undoes that change first.
 * Nobody added that entry for the overlay, so closing leaves it where it is.
 *
 * Removing the entry waits a tick: an effect that runs again at once (React's
 * StrictMode in development, or closing and reopening in one go) keeps the
 * entry it already has instead of popping it and closing itself.
 */
export function useOverlayBack(open: boolean, close: () => void, page?: string) {
  const closeRef = useRef(close);
  const level = useRef(0);
  const adopted = useRef(false);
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
      level.current = depth() + 1;
      adopted.current = false;
      window.history.pushState({ ...(window.history.state ?? {}), [MARK]: level.current }, '');
    }
    let popped = false;
    const onPopState = () => {
      // Back to an entry where this one is still open: another overlay, opened from it, closed.
      if (depth() >= level.current) return;
      popped = true;
      closeRef.current();
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      if (popped || depth() < level.current) return;
      if (adopted.current) {
        const leave = () => window.history.replaceState({ ...(window.history.state ?? {}), [MARK]: level.current - 1 }, '');
        // One opened from it closes at the same time: its entry goes first.
        if (depth() > level.current) window.addEventListener('popstate', leave, { once: true });
        else leave();
        return;
      }
      // Closed from inside the overlay: take back the entry it added.
      pendingBack.current = setTimeout(() => {
        pendingBack.current = null;
        if (depth() >= level.current) window.history.back();
      }, 0);
    };
  }, [open]);

  useEffect(() => {
    if (!open || depth() >= level.current) return;
    adopted.current = true;
    window.history.replaceState({ ...(window.history.state ?? {}), [MARK]: level.current }, '');
  }, [open, page]);
}
