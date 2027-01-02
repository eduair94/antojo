'use client';

import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useNavigation } from '@/components/layout/navigation-progress';
import { track } from '@/lib/analytics';
import { chosenCards, useMyCards, writeCardsCookie, writtenCards } from './cards-store';
import { CARDS_OPEN_EVENT, loadCardsDialog, type CardsRequest } from './open';

const CardsDialog = dynamic(() => loadCardsDialog().then((module) => module.CardsDialog), { ssr: false });

const SEARCH = '/buscar';

/**
 * The one "Mis tarjetas" of the page (root layout). It also keeps the cookie of
 * /buscar in step with the cards, and reads that page again when they changed
 * while it was open: its prices and order count them.
 */
export function CardsHost() {
  const [request, setRequest] = useState<(CardsRequest & { open: boolean }) | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const { refresh } = useNavigation();
  const pathname = usePathname();
  const cards = useMyCards();
  /** /buscar shows the prices of other cards. */
  const stale = useRef(false);
  const open = request?.open ?? false;

  useEffect(() => {
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<CardsRequest>).detail;
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setRequest({ ...detail, open: true });
      track({ name: 'my_cards', params: { action: 'open', source: detail.source, chosen: chosenCards() ? 1 : 0 } });
    };
    window.addEventListener(CARDS_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(CARDS_OPEN_EVENT, onOpen);
  }, []);

  useEffect(() => {
    // Read from the store: on the first render `cards` is still the server's, none.
    const ids = chosenCards();
    stale.current = pathname === SEARCH && (stale.current || writtenCards() !== ids);
    writeCardsCookie(ids);
    // Chosen in another tab or brought by the account. With the picker open, once it closes.
    if (stale.current && !open) {
      stale.current = false;
      refresh();
    }
    // `open` is read, not followed: closing has its own way below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards, pathname, refresh]);

  /** `popped`: Back closed it. Otherwise the entry it added to the history is taken back first, which would cancel a page change. */
  const close = (popped: boolean) => {
    if (!request?.open) return;
    setRequest({ ...request, open: false });
    const chosen = chosenCards() !== '';
    track({ name: 'my_cards', params: { action: 'done', source: request.source, chosen: chosen ? 1 : 0 } });
    const then = () => {
      const changed = stale.current;
      stale.current = false;
      if (chosen && request.onDone) request.onDone();
      else if (changed) refresh();
    };
    if (popped) setTimeout(then, 0);
    else window.addEventListener('popstate', () => setTimeout(then, 0), { once: true });
  };

  if (!request) return null;
  return <CardsDialog open={request.open} returnFocus={opener} onClose={close} />;
}
