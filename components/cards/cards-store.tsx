'use client';

import { createContext, useContext, useLayoutEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { createSavedStore, useSaved } from '@/components/saved/saved-store';
import { CARDS_COOKIE, cardsCookie, parseCardBook, readCardsCookie, type CardBook, type MyCard } from '@/lib/my-cards';

/** The cards the visitor has (lib/my-cards.ts): in this browser and, signed in, in their account (components/saved). */
export const cardStore = createSavedStore<MyCard>({ key: 'antojo:tarjetas', collection: 'antojo_cards', parse: parseCardBook });

export const useCardBook = (): CardBook => useSaved(cardStore);

/** Their ids as one text: what the cookie of /buscar holds. */
export const chosenCards = (): string => cardsCookie(cardStore.get().items.map(({ id }) => id));

const KnownCards = createContext('');

/** The cards the server counted in the page on screen (/buscar); null on a page that counts none. */
let drawn: string | null = null;
const onDrawn = new Set<() => void>();
function setDrawn(cards: string | null): void {
  drawn = cards;
  for (const listener of onDrawn) listener();
}
function subscribeDrawn(listener: () => void): () => void {
  onDrawn.add(listener);
  return () => onDrawn.delete(listener);
}
export const useDrawnCards = (): string | null =>
  useSyncExternalStore(
    subscribeDrawn,
    () => drawn,
    () => null,
  );

/** Under it, the first render already has the cards the server read from the cookie (/buscar): prices do not change as the page loads. */
export function WithCards({ cards, children }: { cards: string; children: ReactNode }) {
  // Back may bring a /buscar drawn with the cards of before: CardsHost compares.
  useLayoutEffect(() => {
    setDrawn(cards);
    return () => setDrawn(null);
  }, [cards]);
  return <KnownCards value={cards}>{children}</KnownCards>;
}

/** Ids of the visitor's cards; none on the server of a cached page and on its first render. */
export function useMyCards(): ReadonlySet<string> {
  const known = useContext(KnownCards);
  const ids = useSyncExternalStore(cardStore.subscribe, chosenCards, () => known);
  return useMemo(() => readCardsCookie(ids), [ids]);
}

/** The server orders /buscar with the cards, so they travel in a cookie that only that page gets. */
export function writeCardsCookie(ids: string): void {
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${CARDS_COOKIE}=${ids}; Path=/buscar; Max-Age=${ids ? 31_536_000 : 0}; SameSite=Lax${secure}`;
}
