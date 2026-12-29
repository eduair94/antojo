import { whenWide } from '@/lib/when-wide';

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

/**
 * Asks AdSense to fill the `<ins>`, once, when the `<ins>` itself has a width. Its box having one is not enough: an ad
 * blocker that hides `ins.adsbygoogle` but lets the script load leaves it 0 px wide in a wide box, and AdSense throws
 * (ANTOJO-H and ANTOJO-K in Sentry). Returns the cleanup.
 */
export function requestAd(unit: HTMLElement): () => void {
  if (unit.dataset.adsbygoogleStatus) return () => {};
  return whenWide(unit, () => {
    try {
      (window.adsbygoogle = window.adsbygoogle ?? []).push({});
    } catch {
      // An ad never breaks the page.
    }
  });
}
