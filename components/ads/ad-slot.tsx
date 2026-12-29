'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { SITE, TRACKING_ENABLED } from '@/lib/site';
import { cn } from '@/lib/utils';
import { whenWide } from '@/lib/when-wide';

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

/**
 * The `<ins>` exists only once its box has a width: in a box 0 px wide AdSense throws ("No slot size for
 * availableWidth=0"), and `push({})` fills the first empty `<ins>` of the page, not a given one, so one left
 * waiting would also take the turn of the next.
 */
function AdUnit({ kind, className }: { kind: AdKind; className?: string }) {
  const box = useRef<HTMLElement>(null);
  const [wide, setWide] = useState(false);

  useEffect(() => (box.current ? whenWide(box.current, () => setWide(true)) : undefined), []);

  return (
    <aside ref={box} aria-label="Publicidad" className={cn('ad-slot my-10', kind === 'display' && 'min-h-[17rem]', className)}>
      <p className="mb-1 text-center text-xs text-muted-foreground">Publicidad</p>
      {wide && <AdIns kind={kind} />}
    </aside>
  );
}

function AdIns({ kind }: { kind: AdKind }) {
  const unit = useRef<HTMLModElement>(null);

  useEffect(() => {
    if (!unit.current || unit.current.dataset.adsbygoogleStatus) return;
    try {
      (window.adsbygoogle = window.adsbygoogle ?? []).push({});
    } catch {
      // An ad never breaks the page.
    }
  }, []);

  return <ins ref={unit} className="adsbygoogle block" data-ad-client={SITE.adsenseClient} data-ad-slot={SITE.adSlots[kind]} {...FORMAT[kind]} />;
}
