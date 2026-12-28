'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { isUnrecorded } from '@/lib/tracking-url';

declare global {
  interface Window {
    clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
  }
}

/** Microsoft's loader: queues calls until the tag arrives. */
function loadClarity(id: string): void {
  if (window.clarity) return;
  const queue: unknown[] = [];
  window.clarity = Object.assign((...args: unknown[]) => void queue.push(args), { q: queue });
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.clarity.ms/tag/${encodeURIComponent(id)}`;
  document.head.appendChild(script);
}

/**
 * Microsoft Clarity session recording, kept away from the visitor's address:
 * it never starts on a URL with coordinates (`lat`/`lng` of a delivery
 * address) and stops before the browser moves to one. The history hooks run
 * before Clarity's own (installed first, and Clarity only reacts while it is
 * running), so no recorded page ever carries the point. The tops visitors
 * share are not recorded either: their text is a stranger's.
 */
export function ClarityRecorder({ id }: { id: string }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const running = useRef(false);

  useEffect(() => {
    const stop = () => {
      if (!running.current) return;
      window.clarity?.('stop');
      running.current = false;
    };
    const { pushState, replaceState } = window.history;
    window.history.pushState = function (data: unknown, unused: string, url?: string | URL | null) {
      if (isUnrecorded(url)) stop();
      return pushState.call(this, data, unused, url);
    };
    window.history.replaceState = function (data: unknown, unused: string, url?: string | URL | null) {
      if (isUnrecorded(url)) stop();
      return replaceState.call(this, data, unused, url);
    };
    const onPopState = () => {
      if (isUnrecorded(window.location.href)) stop();
    };
    window.addEventListener('popstate', onPopState, true);
    return () => {
      window.history.pushState = pushState;
      window.history.replaceState = replaceState;
      window.removeEventListener('popstate', onPopState, true);
    };
  }, []);

  useEffect(() => {
    if (isUnrecorded(window.location.href) || running.current) return;
    if (window.clarity) window.clarity('start');
    else loadClarity(id);
    running.current = true;
  }, [id, pathname, search]);

  return null;
}
