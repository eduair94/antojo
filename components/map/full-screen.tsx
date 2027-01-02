'use client';

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Something of the page that can take the whole screen without being built
 * again: its content lives in a node of its own, and that node moves between
 * its place in the page and <body>. A map keeps its canvas, its tiles and its
 * view. The place in the page keeps its size, so nothing behind it moves.
 *
 * In full screen the page behind does not scroll nor take the keyboard; a
 * dialog opened from here still does, because it arrives later.
 * For the browser only: load it with `dynamic` and `ssr: false`.
 */
export function FullScreen({ full, label, className, children }: { full: boolean; label: string; className?: string; children: ReactNode }) {
  const place = useRef<HTMLDivElement>(null);
  const [host] = useState(() => document.createElement('div'));

  // Before the effects of the content, which measure it.
  useLayoutEffect(() => {
    host.tabIndex = -1;
    if (!full) {
      host.className = 'h-full';
      host.removeAttribute('role');
      host.removeAttribute('aria-modal');
      place.current?.append(host);
      return;
    }
    const root = document.documentElement;
    const behind = [...document.body.children].filter((element): element is HTMLElement => element instanceof HTMLElement && element !== host && !element.inert);
    const { overflow } = root.style;
    // Over the header and the tab bar (z-40) and under the "Cargando…" pill (z-60); dialogs (z-50) come after it in <body>.
    host.className = 'fixed inset-0 z-50 h-dvh bg-background outline-none';
    host.setAttribute('role', 'dialog');
    host.setAttribute('aria-modal', 'true');
    document.body.append(host);
    for (const element of behind) element.inert = true;
    root.style.overflow = 'hidden';
    root.dataset.mapFull = '';
    host.focus({ preventScroll: true });
    return () => {
      for (const element of behind) element.inert = false;
      root.style.overflow = overflow;
      delete root.dataset.mapFull;
    };
  }, [full, host]);

  // Apart: the name changes with the search, and the page behind does not have to be set up again for it.
  useLayoutEffect(() => {
    if (full) host.setAttribute('aria-label', label);
    else host.removeAttribute('aria-label');
  }, [full, host, label]);

  useLayoutEffect(() => () => host.remove(), [host]);

  return (
    <div ref={place} className={className}>
      {createPortal(children, host)}
    </div>
  );
}
