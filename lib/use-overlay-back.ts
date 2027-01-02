'use client';

import { useEffect, useRef } from 'react';
import { adoptOverlay, enterOverlay, leaveOverlay, overlayDepth, type OverlayEntry } from './overlay-history';

export { overlayOpen, releaseOverlay } from './overlay-history';

/**
 * Back (the browser button or a phone's back gesture) closes an open overlay
 * instead of leaving the page, as on the delivery apps. Opening adds one
 * history entry with the same URL; Back pops it and `close` runs. Closing
 * from the overlay itself (its button, Escape) removes that entry again, so
 * the next Back leaves the page as usual (`lib/overlay-history.ts`).
 *
 * An overlay may open a second step of its own (all the photos, then one of
 * them): each entry carries how many are open, so Back closes only the last.
 *
 * `page`: for an overlay that stays open while the page under it changes its
 * own URL (the full-screen map over the search results): what names that URL,
 * and whether it is changing. The new entry is then marked as this overlay's
 * too, so Back still closes only what is on top, and Back on the overlay itself
 * undoes that change first.
 */
export function useOverlayBack(open: boolean, close: () => void, page?: string) {
  const closeRef = useRef(close);
  const entry = useRef<OverlayEntry | null>(null);
  useEffect(() => {
    closeRef.current = close;
  });

  useEffect(() => {
    if (!open) return;
    const mine = enterOverlay(entry.current);
    entry.current = mine;
    const onPopState = () => {
      // Back to an entry where this one is still open: another overlay, opened from it, closed.
      if (overlayDepth() < mine.level) closeRef.current();
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      leaveOverlay(mine);
    };
  }, [open]);

  useEffect(() => {
    if (open && page !== undefined && entry.current) adoptOverlay(entry.current);
  }, [open, page]);
}
