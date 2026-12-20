'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { pageFields } from '@/lib/tracking-url';

/**
 * Reports every page view, including client-side navigations, to GA4, and
 * pins the page fields (`set`) so every later event of the page carries the
 * URL without coordinates too.
 */
export function PageViews({ gaId }: { gaId?: string }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();

  useEffect(() => {
    if (!gaId) return;
    // gtag may still be loading; its queue (dataLayer) keeps the event until then.
    const send = () => {
      const fields = pageFields(window.location.href, document.referrer);
      window.gtag?.('set', fields);
      window.gtag?.('event', 'page_view', { ...fields, page_title: document.title });
    };
    if (window.gtag) send();
    else {
      const timer = window.setTimeout(send, 1500);
      return () => window.clearTimeout(timer);
    }
  }, [gaId, pathname, search]);

  return null;
}
