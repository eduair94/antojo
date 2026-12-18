'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { SITE, TRACKING_ENABLED } from '@/lib/site';
import { cn } from '@/lib/utils';

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

export type AdKind = keyof typeof SITE.adSlots;

const FORMAT: Record<AdKind, Record<string, string>> = {
  display: { 'data-ad-format': 'auto', 'data-full-width-responsive': 'true' },
  multiplex: { 'data-ad-format': 'autorelaxed' },
};

/**
 * A manual AdSense unit (units "antojo-display" and "antojo-multiplex" in the
 * AdSense console), on top of Auto ads. Production only. Labelled
 * "Publicidad" and kept away from the order buttons so it is never mistaken for
 * content. A unit AdSense leaves unfilled collapses (globals.css `.ad-slot`).
 * Keyed by path: a client-side navigation gets a fresh unit.
 */
export function AdSlot({ kind, className }: { kind: AdKind; className?: string }) {
  const pathname = usePathname();
  if (!TRACKING_ENABLED) return null;
  return <AdUnit key={pathname} kind={kind} className={className} />;
}

function AdUnit({ kind, className }: { kind: AdKind; className?: string }) {
  const unit = useRef<HTMLModElement>(null);

  useEffect(() => {
    if (!unit.current || unit.current.dataset.adsbygoogleStatus) return;
    try {
      (window.adsbygoogle = window.adsbygoogle ?? []).push({});
    } catch {
      // An ad never breaks the page.
    }
  }, []);

  return (
    <aside aria-label="Publicidad" className={cn('ad-slot my-10', kind === 'display' && 'min-h-[17rem]', className)}>
      <p className="mb-1 text-center text-xs text-muted-foreground">Publicidad</p>
      <ins ref={unit} className="adsbygoogle block" data-ad-client={SITE.adsenseClient} data-ad-slot={SITE.adSlots[kind]} {...FORMAT[kind]} />
    </aside>
  );
}
