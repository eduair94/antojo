'use client';

import { useEffect, useState } from 'react';

/**
 * The current time, refreshed every minute. Before the page is live it is
 * `initial`: null on a cached page, so it never shows a stale "Abierto", or the
 * moment the server answered on a page that is never cached.
 */
export function useNow(initial: Date | null = null): Date | null {
  const [now, setNow] = useState(initial);
  useEffect(() => {
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}
