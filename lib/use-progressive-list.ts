'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/** How far below the viewport the next batch starts loading, so the visitor rarely reaches the end. */
const PRELOAD_MARGIN = '800px 0px';

const storageKey = (view: string) => `antojo:shown:${window.location.pathname}?${view}`;

/**
 * Grows a long list in batches as the visitor scrolls (infinite scroll).
 * Attach `sentinelRef` to an element right after the list: when it comes
 * near the viewport the next batch shows. `more` does the same for a
 * "show more" button, the fallback when the observer never fires.
 *
 * `view` names what the list shows (its filters and order). A new view
 * starts from the first batch. Each view's count is kept per page in
 * sessionStorage, so coming back from a dish page shows as many items as
 * before and the browser can restore the scroll position.
 */
export function useProgressiveList(total: number, { page, view = '' }: { page: number; view?: string }) {
  const [shown, setShown] = useState(page);
  const [restoredView, setRestoredView] = useState<string | null>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  // After hydration (the first render matches the server's) and on every new view.
  useEffect(() => {
    const saved = Number(sessionStorage.getItem(storageKey(view)));
    setShown(saved > page ? saved : page);
    setRestoredView(view);
  }, [view, page]);

  useEffect(() => {
    if (restoredView === view) sessionStorage.setItem(storageKey(view), String(shown));
  }, [shown, view, restoredView]);

  const more = useCallback(() => setShown((value) => value + page), [page]);
  const done = shown >= total;

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (done || !sentinel || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && more(), { rootMargin: PRELOAD_MARGIN });
    observer.observe(sentinel);
    return () => observer.disconnect();
    // `shown` re-arms the observer: a sentinel still in view after a batch fires again.
  }, [done, more, shown]);

  return { shown: Math.min(shown, total), more, done, sentinelRef };
}
