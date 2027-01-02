'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useLayoutEffect } from 'react';
import { AD_FREE_ATTRIBUTE, NO_ADS_ATTRIBUTE, adsAllowed } from '@/lib/ads';
import { SITE } from '@/lib/site';

const SRC = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${SITE.adsenseClient}`;

/**
 * Google AdSense Auto ads. The tag is added once React has taken over the page,
 * never in the server's HTML: it puts an iframe straight under <html>, and when
 * that happened before hydration React threw the whole page away and drew it
 * again (error #418, on every load of the long lists). Added by hand and not
 * with next/script, whose data-nscript attribute the AdSense tag rejects with a
 * console warning. Auto ads place themselves (settings of antojate.uy in
 * the AdSense console); the fixed units are AdSlot (ad-slot.tsx), whose requests
 * wait in `window.adsbygoogle` until the tag runs.
 */
export function AdSense() {
  const pathname = usePathname();
  const search = useSearchParams();
  // Pause before a manual unit can request an ad, including a move within /buscar or /mapa.
  useLayoutEffect(() => {
    const allowed = adsAllowed(pathname, document.querySelector(`[${NO_ADS_ATTRIBUTE}]`) !== null, window.location.href, document.referrer);
    // The tag stays once a page loaded it: on a page without ads it must also stop asking for them.
    const queue: unknown[] & { pauseAdRequests?: 0 | 1 } = (window.adsbygoogle ??= []);
    queue.pauseAdRequests = allowed ? 0 : 1;
    // An ad already on the screen (an anchor at the bottom) outlives the page it came with: globals.css takes it off.
    document.documentElement.toggleAttribute(AD_FREE_ATTRIBUTE, !allowed);
    if (!allowed) return;
    if (document.querySelector(`script[src="${SRC}"]`)) return;
    const tag = document.createElement('script');
    tag.async = true;
    tag.crossOrigin = 'anonymous';
    tag.src = SRC;
    document.head.appendChild(tag);
  }, [pathname, search]);
  return null;
}
