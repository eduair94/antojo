'use client';

import { ChevronDown, MapPin } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAddressUi } from './address-provider';
import { useAddressBook } from './address-store';

/**
 * "Enviar a Casa": the address in use, opening the address manager. `bar` is the full-width phone row.
 * `openVia` hands the opening to the caller, for a button inside an overlay that has to close first.
 */
export function AddressButton({ variant = 'chip', className, openVia }: { variant?: 'chip' | 'bar'; className?: string; openVia?: (open: () => void) => void }) {
  const { selected } = useAddressBook();
  const { openAddresses } = useAddressUi();
  const open = () => openAddresses({ adding: !selected });

  return (
    <button
      type="button"
      onClick={() => (openVia ? openVia(open) : open())}
      aria-haspopup="dialog"
      className={cn(
        'inline-flex min-w-0 items-center gap-1.5 text-sm transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
        variant === 'chip' ? 'h-10 max-w-56 rounded-full px-3 hover:bg-muted' : 'h-10 w-full rounded-lg px-1',
        className,
      )}
    >
      <MapPin className="size-4 shrink-0 text-ember" aria-hidden="true" />
      {selected ? (
        <span className="min-w-0 truncate">
          <span className="text-muted-foreground">Enviar a </span>
          <span className="font-semibold">{selected.label}</span>
          {variant === 'bar' ? (
            <span className="text-muted-foreground" data-clarity-mask="true">
              {' '}
              · {selected.line}
            </span>
          ) : null}
        </span>
      ) : (
        <span className="truncate font-medium">Poné tu dirección</span>
      )}
      <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    </button>
  );
}
