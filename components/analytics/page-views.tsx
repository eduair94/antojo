'use client';

import { Analytics as VercelAnalytics } from '@vercel/analytics/next';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';

/** Page URL without the visitor's coordinates (lat/lng from "usar mi ubicación"). */
export function withoutCoordinates(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.searchParams.delete('lat');
    parsed.searchParams.delete('lng');
    return parsed.toString();
  } catch {
    return url;
  }
}

/** Reports every page view, including client-side navigations, to Vercel and GA4. */
export function PageViews({ gaId }: { gaId?: string }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();

  useEffect(() => {
    if (!gaId) return;
    // gtag may still be loading; its queue (dataLayer) keeps the event until then.
    const send = () => window.gtag?.('event', 'page_view', { page_location: withoutCoordinates(window.location.href), page_title: document.title });
    if (window.gtag) send();
    else {
      const timer = window.setTimeout(send, 1500);
      return () => window.clearTimeout(timer);
    }
  }, [gaId, pathname, search]);

  return <VercelAnalytics beforeSend={(event) => ({ ...event, url: withoutCoordinates(event.url) })} />;
}
