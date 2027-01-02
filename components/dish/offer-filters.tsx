'use client';

import { createContext, useContext, useMemo, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { EMPTY_OFFER_FILTERS, offerQuery, parseOfferFilters, type OfferFilters } from '@/lib/offer-table';
import { useUrlFilters } from '@/lib/use-url-filters';

interface OfferFiltersState {
  filters: OfferFilters;
  setFilters: Dispatch<SetStateAction<OfferFilters>>;
}

const Context = createContext<OfferFiltersState | null>(null);

/** Holds the filters of a dish's list (and its URL) for everything on the page that reads or changes them: the list and the price bars of the header. */
export function OfferFiltersProvider({ children }: { children: ReactNode }) {
  const [filters, setFilters] = useUrlFilters(EMPTY_OFFER_FILTERS, parseOfferFilters, offerQuery);
  const state = useMemo(() => ({ filters, setFilters }), [filters, setFilters]);
  return <Context.Provider value={state}>{children}</Context.Provider>;
}

export function useOfferFilters(): OfferFiltersState {
  const state = useContext(Context);
  if (!state) throw new Error('useOfferFilters needs an OfferFiltersProvider above it');
  return state;
}
