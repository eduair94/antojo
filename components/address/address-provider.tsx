'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { createContext, Suspense, useCallback, useContext, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useNavigation } from '@/components/layout/navigation-progress';
import { deliveryParams, type Address } from '@/lib/addresses';
import { AddressDialog } from './address-dialog';

interface AddressUi {
  /** Opens the address manager; `adding` starts on the new-address form. */
  openAddresses: (options?: { adding?: boolean }) => void;
}

const AddressContext = createContext<AddressUi>({ openAddresses: () => {} });

export function useAddressUi(): AddressUi {
  return useContext(AddressContext);
}

/**
 * Holds the one address dialog of the page. Choosing an address while on
 * /buscar re-runs the search for it, like changing the address in a delivery app.
 */
export function AddressProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ open: boolean; adding: boolean }>({ open: false, adding: false });
  // The dialog has no trigger of its own: whatever had focus when it was asked for gets it back.
  const opener = useRef<HTMLElement | null>(null);
  const openAddresses = useCallback((options?: { adding?: boolean }) => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setState({ open: true, adding: Boolean(options?.adding) });
  }, []);
  const value = useMemo(() => ({ openAddresses }), [openAddresses]);

  return (
    <AddressContext.Provider value={value}>
      {children}
      {/* useSearchParams needs a Suspense boundary on statically rendered pages. */}
      <Suspense fallback={null}>
        <ConnectedDialog open={state.open} adding={state.adding} opener={opener} onOpenChange={(open) => setState((prev) => ({ ...prev, open }))} />
      </Suspense>
    </AddressContext.Provider>
  );
}

function ConnectedDialog({ open, adding, opener, onOpenChange }: { open: boolean; adding: boolean; opener: RefObject<HTMLElement | null>; onOpenChange: (open: boolean) => void }) {
  const { navigate } = useNavigation();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const onChosen = useCallback(
    (address: Address | null) => {
      onOpenChange(false);
      if (pathname !== '/buscar') return;
      const params = new URLSearchParams(searchParams.toString());
      params.delete('pagina');
      if (address) {
        params.delete('zona');
        for (const [key, value] of Object.entries(deliveryParams(address))) params.set(key, value);
      } else if (params.get('envio') === '1') {
        for (const key of ['lat', 'lng', 'envio']) params.delete(key);
      }
      navigate(`/buscar?${params.toString()}`, { scroll: false });
    },
    [navigate, onOpenChange, pathname, searchParams],
  );

  return <AddressDialog open={open} startAdding={adding} returnFocus={opener} onOpenChange={onOpenChange} onChosen={onChosen} />;
}
