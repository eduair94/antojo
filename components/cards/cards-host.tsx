'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState } from 'react';
import { holdRecording } from '@/components/analytics/recording';
import { useNavigation } from '@/components/layout/navigation-progress';
import { track } from '@/lib/analytics';
import { chosenCards, useDrawnCards, useMyCards, writeCardsCookie } from './cards-store';
import { CARDS_OPEN_EVENT, loadCardsDialog, type CardsRequest } from './open';

const CardsDialog = dynamic(() => loadCardsDialog().then((module) => module.CardsDialog), { ssr: false });

/** The picker takes this long to fade out. */
const FADE_MS = 500;

/**
 * The one "Mis tarjetas" of the page (root layout). It also keeps the cookie of
 * /buscar in step with the cards, and reads that page again when it was drawn
 * with other ones (chosen while it was open, or Back to one of before): its prices and order count them.
 */
export function CardsHost() {
  const [request, setRequest] = useState<(CardsRequest & { open: boolean }) | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const { refresh } = useNavigation();
  const cards = useMyCards();
  const drawn = useDrawnCards();
  /** What was asked for already: with cookies off the page comes back the same, and asking again would never end. */
  const asked = useRef('');
  const fading = useRef<ReturnType<typeof setTimeout>>(undefined);
  const open = request?.open ?? false;

  useEffect(() => {
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<CardsRequest>).detail;
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      clearTimeout(fading.current);
      holdRecording(true);
      setRequest({ ...detail, open: true });
      track({ name: 'my_cards', params: { action: 'open', source: detail.source, chosen: chosenCards() ? 1 : 0 } });
    };
    window.addEventListener(CARDS_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(CARDS_OPEN_EVENT, onOpen);
  }, []);

  /** Reads /buscar again when it counts other cards than the visitor's. */
  const update = useCallback(() => {
    // Read from the store: on the first render `cards` is still the server's, none.
    const ids = chosenCards();
    const wanted = drawn !== null && drawn !== ids ? `${drawn}|${ids}` : '';
    if (wanted && wanted !== asked.current) refresh();
    asked.current = wanted;
  }, [drawn, refresh]);

  useEffect(() => {
    writeCardsCookie(chosenCards());
    // Chosen in another tab, brought by the account, or a page of before. With the picker open, once it closes.
    if (!open) update();
    // `open` is read, not followed: closing has its own way below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards, update]);

  /** `popped`: Back closed it. Otherwise the entry it added to the history is taken back first, which would cancel a page change. */
  const close = (popped: boolean) => {
    if (!request?.open) return;
    setRequest({ ...request, open: false });
    const chosen = chosenCards() !== '';
    track({ name: 'my_cards', params: { action: 'done', source: request.source, chosen: chosen ? 1 : 0 } });
    fading.current = setTimeout(() => holdRecording(false), FADE_MS);
    const then = () => {
      if (chosen && request.onDone) request.onDone();
      else update();
    };
    if (popped) setTimeout(then, 0);
    else window.addEventListener('popstate', () => setTimeout(then, 0), { once: true });
  };

  if (!request) return null;
  return <CardsDialog open={request.open} returnFocus={opener} onClose={close} />;
}
