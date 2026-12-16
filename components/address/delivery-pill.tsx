'use client';

import { Check, MapPin } from 'lucide-react';
import Link from 'next/link';
import { pillClass } from '@/components/search/pill';
import { deliveryParams, isAddressPoint } from '@/lib/addresses';
import { searchHref, type SearchState } from '@/lib/search';
import { useAddressUi } from './address-provider';
import { useAddressBook } from './address-store';

/**
 * First quick filter: limit the search to places that can deliver to the
 * chosen address. Without a saved address it opens the address manager.
 */
export function DeliveryPill({ state }: { state: SearchState }) {
  const { selected } = useAddressBook();
  const { openAddresses } = useAddressUi();

  if (state.envio) {
    const label = selected && isAddressPoint(selected, state.lat, state.lng) ? selected.label : 'tu dirección';
    return (
      <Link href={searchHref(state, { lat: undefined, lng: undefined, envio: undefined })} aria-pressed scroll={false} className={pillClass(true)}>
        <Check className="size-4" aria-hidden="true" />
        Envío a {label}
      </Link>
    );
  }
  if (selected) {
    return (
      <Link href={searchHref(state, { ...deliveryParams(selected), envio: true, zona: undefined })} aria-pressed={false} scroll={false} className={pillClass(false)}>
        <MapPin className="size-4 text-ember" aria-hidden="true" />
        Envío a {selected.label}
      </Link>
    );
  }
  return (
    <button type="button" onClick={() => openAddresses({ adding: true })} aria-haspopup="dialog" className={pillClass(false)}>
      <MapPin className="size-4 text-ember" aria-hidden="true" />
      Envío a domicilio
    </button>
  );
}
