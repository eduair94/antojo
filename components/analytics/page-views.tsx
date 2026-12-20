'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { pageFields } from '@/lib/tracking-url';

/**
 * Reports client-side navigations to GA4 as page views, and pins the page
 * fields (`set`) so every later event carries the URL without coordinates.
 * The first page of a visit is not sent here: gtag sends that page_view itself
 * (enhanced measurement "page loads", always on), with the fields the inline
 * script pinned (gaPageFieldsScript); sending it here too counted it twice.
 */
export function PageViews({ gaId }: { gaId?: string }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const landed = useRef(false);

  useEffect(() => {
    if (!gaId) return;
    if (!landed.current) {
      landed.current = true;
      return;
    }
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
