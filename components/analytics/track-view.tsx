'use client';

import { useEffect } from 'react';
import { track, type AnalyticsEvent } from '@/lib/analytics';

/** Reports an event once when the page that renders it is shown (and again when the event changes). */
export function TrackView({ event }: { event: AnalyticsEvent }) {
  const key = JSON.stringify(event);

  useEffect(() => {
    const send = () => track(JSON.parse(key) as AnalyticsEvent);
    // gtag may still be loading on a first visit: wait a little longer than PageViews, so the page view goes first.
    if (window.gtag) send();
    else {
      const timer = window.setTimeout(send, 1600);
      return () => window.clearTimeout(timer);
    }
  }, [key]);

  return null;
}
