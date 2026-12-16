'use client';

import type { ComponentProps } from 'react';
import { track, type AnalyticsEvent } from '@/lib/analytics';

/** An outbound link that reports an event when followed. */
export function TrackLink({ event, onClick, ...props }: ComponentProps<'a'> & { event: AnalyticsEvent }) {
  return (
    <a
      {...props}
      onClick={(clickEvent) => {
        track(event);
        onClick?.(clickEvent);
      }}
    />
  );
}
