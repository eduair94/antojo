'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { createContext, Suspense, useCallback, useContext, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useNavigation } from '@/components/layout/navigation-progress';
import { deliveryParams, NEAR_POINT, type Address } from '@/lib/addresses';
import { looksLikeAddress } from '@/lib/typed-address';
import { AddressDialog } from './address-dialog';

interface AddressUi {
  /** Opens the address manager; `adding` starts on the new-address form, with `line` already written in it. */
  openAddresses: (options?: { adding?: boolean; line?: string }) => void;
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
  const [state, setState] = useState<{ open: boolean; adding: boolean; line?: string }>({ open: false, adding: false });
  // The dialog has no trigger of its own: whatever had focus when it was asked for gets it back.
  const opener = useRef<HTMLElement | null>(null);
  const openAddresses = useCallback((options?: { adding?: boolean; line?: string }) => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setState({ open: true, adding: Boolean(options?.adding), line: options?.line });
  }, []);
  const value = useMemo(() => ({ openAddresses }), [openAddresses]);

  return (
    <AddressContext.Provider value={value}>
      {children}
      {/* useSearchParams needs a Suspense boundary on statically rendered pages. */}
      <Suspense fallback={null}>
        <ConnectedDialog open={state.open} adding={state.adding} line={state.line} opener={opener} onOpenChange={(open) => setState((prev) => ({ ...prev, open }))} />
      </Suspense>
    </AddressContext.Provider>
  );
}

function ConnectedDialog({
  open,
  adding,
  line,
  opener,
  onOpenChange,
}: {
  open: boolean;
  adding: boolean;
  line?: string;
  opener: RefObject<HTMLElement | null>;
  onOpenChange: (open: boolean) => void;
}) {
  const { navigate } = useNavigation();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const onChosen = useCallback(
    (address: Address | null) => {
      onOpenChange(false);
      if (pathname !== '/buscar') return;
      const params = new URLSearchParams(searchParams.toString());
      params.delete('pagina');
      params.delete(NEAR_POINT);
      // The address was typed as if it were a dish: it is set now, and no menu has it.
      if (looksLikeAddress(params.get('q'))) params.delete('q');
      if (address) {
        params.delete('zona');
        for (const [key, value] of Object.entries(deliveryParams(address))) params.set(key, value);
        // Chosen after a search that names a zone ("sushi pocitos"): the address wins.
        params.set(NEAR_POINT, '1');
      } else if (params.get('envio') === '1') {
        for (const key of ['lat', 'lng', 'envio']) params.delete(key);
      }
      navigate(`/buscar?${params.toString()}`, { scroll: false });
    },
    [navigate, onOpenChange, pathname, searchParams],
  );

  return <AddressDialog open={open} startAdding={adding} startLine={line} returnFocus={opener} onOpenChange={onOpenChange} onChosen={onChosen} />;
}
