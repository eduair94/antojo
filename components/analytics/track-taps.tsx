'use client';

import type { ReactNode } from 'react';
import { track, type AnalyticsEvent } from '@/lib/analytics';

/**
 * Reports an event when any link inside is followed to a page of the site, for lists rendered on the server.
 * A card that only opens its quick view does not count; the link inside that view does.
 */
export function TrackTaps({ event, children }: { event: AnalyticsEvent; children: ReactNode }) {
  return (
    <div
      onClickCapture={({ target }) => {
        if (target instanceof Element && target.closest('a[href^="/"]:not([data-preview])')) track(event);
      }}
    >
      {children}
    </div>
  );
}
