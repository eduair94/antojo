import { SITE } from '@/lib/site';

/**
 * Google AdSense Auto ads. The tag goes in as a plain async script (React
 * hoists it into <head>): next/script adds a data-nscript attribute that the
 * AdSense tag rejects with a console warning. Where the ads go is set in the
 * AdSense console (Auto ads of cambio-uruguay.com), not here.
 */
export function AdSense() {
  return <script async src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${SITE.adsenseClient}`} crossOrigin="anonymous" />;
}
