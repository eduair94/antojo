'use client';

import { MapPin } from 'lucide-react';
import Link from 'next/link';
import { useAddressBook } from '@/components/address/address-store';
import { AskAddress } from '@/components/address/ask-address';
import { Button } from '@/components/ui/button';
import { deliveryParams } from '@/lib/addresses';
import { searchHref, type SearchState } from '@/lib/search';

/** Above the results of a whole city: the way to those near the visitor's address, or to say where that is. */
export function SearchNear({ state }: { state: SearchState }) {
  const { selected } = useAddressBook();
  if (!selected) {
    return (
      <AskAddress title="¿Te lo envían a tu casa?" className="mb-6">
        Poné tu dirección y te mostramos los lugares que te quedan cerca.
      </AskAddress>
    );
  }
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-xl border border-gilt/60 bg-gilt/10 p-4">
      <p className="min-w-0 flex-1 basis-56">
        <span className="block font-semibold">Estás viendo toda la ciudad</span>
        <span className="block truncate text-sm text-muted-foreground" data-clarity-mask="true">
          Tu dirección: {selected.label} · {selected.line}
        </span>
      </p>
      <Button asChild className="h-11 max-sm:w-full">
        <Link href={searchHref(state, { ...deliveryParams(selected), envio: true, zona: undefined })} scroll={false}>
          <MapPin aria-hidden="true" />
          Ver los que quedan cerca
        </Link>
      </Button>
    </div>
  );
}
