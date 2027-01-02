'use client';

import { MapPinned } from 'lucide-react';
import Link from 'next/link';
import { createContext, useContext, useEffect, useMemo, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { useAddressBook } from '@/components/address/address-store';
import { Button } from '@/components/ui/button';
import { offerMapHref } from '@/lib/map';
import { EMPTY_OFFER_FILTERS, offerQuery, parseOfferFilters, type OfferFilters } from '@/lib/offer-table';
import { looksLikeAddress } from '@/lib/typed-address';
import { useUrlFilters } from '@/lib/use-url-filters';

interface OfferFiltersState {
  filters: OfferFilters;
  setFilters: Dispatch<SetStateAction<OfferFilters>>;
}

const Context = createContext<OfferFiltersState | null>(null);

/** Holds the filters of a dish's list (and its URL) for everything on the page that reads or changes them: the list and the price bars of the header. */
export function OfferFiltersProvider({ children }: { children: ReactNode }) {
  const [filters, setFilters] = useUrlFilters(EMPTY_OFFER_FILTERS, parseOfferFilters, offerQuery);
  const addressId = useAddressBook().selected?.id;
  // The street typed as a filter became the visitor's address: as a filter it would keep the list empty. Here and not in the list: it must run after the URL is read.
  useEffect(() => {
    if (addressId) setFilters((current) => (looksLikeAddress(current.texto) ? { ...current, texto: '' } : current));
  }, [addressId, setFilters]);
  const state = useMemo(() => ({ filters, setFilters }), [filters, setFilters]);
  return <Context.Provider value={state}>{children}</Context.Provider>;
}

export function useOfferFilters(): OfferFiltersState {
  const state = useContext(Context);
  if (!state) throw new Error('useOfferFilters needs an OfferFiltersProvider above it');
  return state;
}

/** To the map, with the filters of the list that it understands. A page without a list has the same link without them. */
export function OfferMapLink({ href }: { href: string }) {
  const state = useContext(Context);
  const { selected } = useAddressBook();
  return (
    <Button variant="outline" asChild>
      <Link href={state ? offerMapHref(href, state.filters, Boolean(selected)) : href}>
        <MapPinned />
        <span>
          <span className="max-md:sr-only">Ver en el </span>
          <span className="max-md:capitalize">mapa</span>
        </span>
      </Link>
    </Button>
  );
}
