'use client';

import { ListOrdered } from 'lucide-react';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { useNavigation } from '@/components/layout/navigation-progress';
import { Button } from '@/components/ui/button';
import { MAX_OWN_TOPS, ownTopPath, type TopPick } from '@/lib/own-tops';
import { createTop, type TopOrigin } from './own-top-store';

/** Starts a top with what it is given and opens it to edit. */
export function MakeTop({
  from,
  title,
  entries,
  children,
  ...button
}: { from: TopOrigin; title?: string; entries?: readonly TopPick[]; children: ReactNode } & Pick<ComponentProps<typeof Button>, 'variant' | 'size' | 'className'>) {
  const { navigate } = useNavigation();
  const [full, setFull] = useState(false);
  return (
    <>
      <Button
        type="button"
        {...button}
        onClick={() => {
          const id = createTop(from, title, entries);
          setFull(!id);
          if (id) navigate(ownTopPath(id));
        }}
      >
        <ListOrdered aria-hidden="true" />
        {children}
      </Button>
      <span role="alert" className="text-sm text-destructive empty:hidden">
        {full ? `Ya tenés ${MAX_OWN_TOPS} tops: borrá uno para hacer otro.` : ''}
      </span>
    </>
  );
}
