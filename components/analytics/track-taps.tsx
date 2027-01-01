'use client';

import type { ReactNode } from 'react';
import { track, type AnalyticsEvent } from '@/lib/analytics';

/** Reports an event when any link inside is followed, for lists rendered on the server. */
export function TrackTaps({ event, children }: { event: AnalyticsEvent; children: ReactNode }) {
  return (
    <div
      onClickCapture={({ target }) => {
        if (target instanceof Element && target.closest('a[href]')) track(event);
      }}
    >
      {children}
    </div>
  );
}
