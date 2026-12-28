'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { ADMIN_PATH } from '@/lib/admin/path';
import { SHARED_TOPS_PATH } from '@/lib/own-tops';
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
  // Tops written by visitors carry no ads: nobody checked their words before they were up. Nor does the owner's panel.
  const pathname = usePathname();
  const allowed = !pathname?.startsWith(SHARED_TOPS_PATH) && !pathname?.startsWith(ADMIN_PATH);
  useEffect(() => {
    if (!allowed) return;
    if (document.querySelector(`script[src="${SRC}"]`)) return;
    const tag = document.createElement('script');
    tag.async = true;
    tag.crossOrigin = 'anonymous';
    tag.src = SRC;
    document.head.appendChild(tag);
  }, [allowed]);
  return null;
}
