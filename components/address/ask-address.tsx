'use client';

import { ChevronRight, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAddressUi } from './address-provider';

/** Asks where the visitor lives before they choose or call a place that does not deliver there. One button, the dialog does the rest. */
export function AskAddress({
  title,
  children,
  line,
  compact = false,
  className,
}: {
  title: string;
  children: string;
  /** The street already typed. */
  line?: string;
  /** One line that is the button itself, above a list that should start on the first screen. */
  compact?: boolean;
  className?: string;
}) {
  const { openAddresses } = useAddressUi();
  const ask = () => openAddresses({ adding: true, line });
  if (compact) {
    return (
      <button
        type="button"
        onClick={ask}
        aria-haspopup="dialog"
        className={cn(
          'flex min-h-11 w-full items-center gap-2 rounded-xl border border-gilt/60 bg-gilt/10 px-3 py-2 text-left text-sm transition-colors outline-none hover:bg-gilt/20 focus-visible:ring-3 focus-visible:ring-ring/50 sm:text-base',
          className,
        )}
      >
        <MapPin className="size-5 shrink-0 text-ember" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="font-semibold">{title}</span> {children}
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>
    );
  }
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-xl border border-gilt/60 bg-gilt/10 p-4', className)}>
      <div className="min-w-0 flex-1 basis-56">
        <p className="font-semibold">{title}</p>
        <p className="text-sm text-pretty text-muted-foreground">{children}</p>
      </div>
      <Button type="button" className="h-11 max-sm:w-full" onClick={ask} aria-haspopup="dialog">
        <MapPin aria-hidden="true" />
        Poner mi dirección
      </Button>
    </div>
  );
}
