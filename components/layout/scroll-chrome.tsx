'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { CHROME_START, nextChrome } from '@/lib/scroll-chrome';

/**
 * Phones: the site header and the tab bar leave while the page scrolls down and
 * come back on the first scroll up, so a menu or a list of places gets the screen.
 *
 * It only sets `data-chrome="hidden"` on <html>. What moves is CSS (globals.css,
 * `[data-site-chrome]` and `--chrome-top`) and applies below `md` only, so no
 * component renders again while the page scrolls. Every page starts with the bars shown.
 */
export function ScrollChrome() {
  const pathname = usePathname();

  useEffect(() => {
    const root = document.documentElement;
    let state = { ...CHROME_START, y: Math.max(0, window.scrollY) };
    let frame = 0;

    const read = () => {
      frame = 0;
      const next = nextChrome(state, window.scrollY, root.scrollHeight - window.innerHeight);
      if (next.hidden !== state.hidden) {
        if (next.hidden) root.dataset.chrome = 'hidden';
        else delete root.dataset.chrome;
      }
      state = next;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
      delete root.dataset.chrome;
    };
  }, [pathname]);

  return null;
}
