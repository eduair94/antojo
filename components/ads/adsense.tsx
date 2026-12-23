'use client';

import { useEffect } from 'react';
import { SITE } from '@/lib/site';

const SRC = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${SITE.adsenseClient}`;

/**
 * Google AdSense Auto ads. The tag is added once React has taken over the page,
 * never in the server's HTML: it puts an iframe straight under <html>, and when
 * that happened before hydration React threw the whole page away and drew it
 * again (error #418, on every load of the long lists). Added by hand and not
 * with next/script, whose data-nscript attribute the AdSense tag rejects with a
 * console warning. Auto ads place themselves (settings of cambio-uruguay.com in
 * the AdSense console); the fixed units are AdSlot (ad-slot.tsx), whose requests
 * wait in `window.adsbygoogle` until the tag runs.
 */
export function AdSense() {
  useEffect(() => {
    if (document.querySelector(`script[src="${SRC}"]`)) return;
    const tag = document.createElement('script');
    tag.async = true;
    tag.crossOrigin = 'anonymous';
    tag.src = SRC;
    document.head.appendChild(tag);
  }, []);
  return null;
}
