'use client';

import Link from 'next/link';
import type { ComponentProps } from 'react';
import { releaseOverlay } from '@/lib/use-overlay-back';

/**
 * A link from the quick view to a page. The page takes the place of the
 * view's own history entry, so Back from there returns to the list at once.
 * `onGo` hears whether the visitor leaves: in another tab the view stays as it is.
 */
export function GoLink({ onGo, ...props }: Omit<ComponentProps<typeof Link>, 'replace' | 'onClick'> & { onGo: (leaves: boolean) => void }) {
  return (
    <Link
      {...props}
      replace
      onClick={(event) => {
        const leaves = event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
        onGo(leaves);
        if (leaves) releaseOverlay();
      }}
    />
  );
}
