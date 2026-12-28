'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { countsAsPageView, isSharedTop, pageFields, pageTitle } from '@/lib/tracking-url';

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
  const last = useRef<string | null>(null);
  /** Whether a shared top pinned the title for every event: from then on each page has to state its own. */
  const titled = useRef(false);

  useEffect(() => {
    if (!gaId) return;
    const here = search ? `${pathname}?${search}` : pathname;
    const previous = last.current;
    last.current = here;
    if (previous === null) return;
    if (!countsAsPageView(previous, here)) {
      // Same page, new state (the map's filters): later events carry the new URL, no page view.
      window.gtag?.('set', pageFields(window.location.href, document.referrer));
      return;
    }
    // gtag may still be loading; its queue (dataLayer) keeps the event until then.
    const send = () => {
      const { href, origin } = window.location;
      const page_title = pageTitle(href, origin + previous, document.title);
      const fields = pageFields(href, document.referrer);
      titled.current ||= isSharedTop(href) || isSharedTop(origin + previous);
      window.gtag?.('set', titled.current ? { ...fields, page_title } : fields);
      window.gtag?.('event', 'page_view', { ...fields, page_title });
    };
    if (window.gtag) send();
    else {
      const timer = window.setTimeout(send, 1500);
      return () => window.clearTimeout(timer);
    }
  }, [gaId, pathname, search]);

  return null;
}
