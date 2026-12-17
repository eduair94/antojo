'use client';

import type { Ref } from 'react';
import { Button } from '@/components/ui/button';
import { count } from '@/lib/format';

/**
 * The foot of an infinite list: the sentinel that loads the next batch as it
 * nears the viewport, how much is in view, and a button for when the
 * automatic load does not fire (no IntersectionObserver, a very tall screen).
 */
export function LoadMore({
  sentinelRef,
  shown,
  total,
  batch,
  onMore,
  noun,
}: {
  sentinelRef: Ref<HTMLDivElement>;
  shown: number;
  total: number;
  batch: number;
  onMore: () => void;
  noun: string;
}) {
  if (shown >= total) return null;
  return (
    <div ref={sentinelRef} className="mt-8 flex flex-col items-center gap-3 text-center">
      <p className="tabular text-sm text-muted-foreground">
        Viendo {count(shown)} de {count(total)} {noun}
      </p>
      <Button variant="outline" onClick={onMore}>
        Mostrar {count(Math.min(batch, total - shown))} más
      </Button>
    </div>
  );
}
