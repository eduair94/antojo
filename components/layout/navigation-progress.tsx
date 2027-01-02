'use client';

import { LoaderCircle } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { createContext, Suspense, useCallback, useContext, useEffect, useMemo, useState, useTransition, type ReactNode } from 'react';
import { isPageChange } from '@/lib/navigation';

/** `replace`: in place of the current history entry, not after it. */
type Navigate = (href: string, options?: { scroll?: boolean; replace?: boolean }) => void;

const NavigationContext = createContext<{ navigate: Navigate; refresh: () => void; pending: boolean } | null>(null);

/** How long a navigation may run before the loading veil gives up: the page stays usable even if a request never answers. */
const GIVE_UP_MS = 20_000;

/**
 * `navigate(href)` moves to another page in place and keeps `pending` true
 * until the new page has rendered. Use it instead of `router.push` so the
 * visitor sees that something is happening (search results can take seconds).
 * `refresh()` reads the same page again, with the same feedback.
 */
export function useNavigation() {
  const value = useContext(NavigationContext);
  if (!value) throw new Error('useNavigation needs <NavigationProvider> (root layout)');
  return value;
}

/** Ends a link navigation when the URL it went to shows up. Needs Suspense: it reads the search parameters. */
function UrlWatch({ onChange }: { onChange: () => void }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  useEffect(() => onChange(), [pathname, search, onChange]);
  return null;
}

/**
 * Feedback for every page change, in the root layout: a thin bar along the top
 * of the screen at once, and after a moment the page dims under a "Cargando…"
 * pill. Navigations started in code go through `navigate` (a transition, so
 * `pending` lasts exactly until the new page is on screen); link taps are seen
 * by a click listener and end when the URL changes. The bar, the pill and the
 * dimming key off `data-navigating` on <html> (the `navigating:` variant in globals.css).
 */
export function NavigationProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [transitionPending, startTransition] = useTransition();
  const [linkPending, setLinkPending] = useState(false);
  const pending = transitionPending || linkPending;

  const navigate = useCallback<Navigate>((href, { replace = false, ...options } = {}) => startTransition(() => router[replace ? 'replace' : 'push'](href, options)), [router]);
  const refresh = useCallback(() => startTransition(() => router.refresh()), [router]);
  const settle = useCallback(() => setLinkPending(false), []);

  useEffect(() => {
    // Capture phase: next/link cancels the click's default before a bubbling listener could look at it.
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if ((anchor.target && anchor.target !== '_self') || anchor.hasAttribute('download')) return;
      // A card that opens its quick view: the page stays.
      if (anchor.dataset.preview !== undefined) return;
      if (isPageChange(window.location.href, anchor.href)) setLinkPending(true);
    };
    document.addEventListener('click', onClick, true);
    window.addEventListener('popstate', settle);
    return () => {
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('popstate', settle);
    };
  }, [settle]);

  useEffect(() => {
    if (!linkPending) return;
    const timer = setTimeout(settle, GIVE_UP_MS);
    return () => clearTimeout(timer);
  }, [linkPending, settle]);

  useEffect(() => {
    const root = document.documentElement;
    if (!pending) {
      delete root.dataset.navigating;
      return;
    }
    root.dataset.navigating = '';
    // A transition that never ends (a request that hangs) must not leave the page dimmed.
    const timer = setTimeout(() => delete root.dataset.navigating, GIVE_UP_MS);
    return () => clearTimeout(timer);
  }, [pending]);

  const value = useMemo(() => ({ navigate, refresh, pending }), [navigate, refresh, pending]);

  return (
    <NavigationContext.Provider value={value}>
      {children}
      <Suspense fallback={null}>
        <UrlWatch onChange={settle} />
      </Suspense>
      {/* A thin bar at once (after 0.1 s, so instant pages do not flash it), then the "Cargando…" pill while <main> dims (layout.tsx). */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-0.5 overflow-hidden opacity-0 transition-opacity navigating:opacity-100 navigating:delay-100"
      >
        <span className="block h-full w-1/3 bg-ember navigating:animate-nav-progress" />
      </div>
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed top-1/2 left-1/2 z-[60] -translate-1/2 opacity-0 transition-opacity navigating:opacity-100 navigating:delay-300"
      >
        {pending ? (
          <span className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-popover px-4 text-sm font-medium text-popover-foreground shadow-lg">
            <LoaderCircle className="size-4 animate-spin text-ember" aria-hidden="true" />
            Cargando…
          </span>
        ) : null}
      </div>
    </NavigationContext.Provider>
  );
}
