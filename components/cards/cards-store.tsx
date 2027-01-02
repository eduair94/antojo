'use client';

import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { createSavedStore, useSaved } from '@/components/saved/saved-store';
import { CARDS_COOKIE, cardsCookie, parseCardBook, readCardsCookie, type CardBook, type MyCard } from '@/lib/my-cards';

/** The cards the visitor has (lib/my-cards.ts): in this browser and, signed in, in their account (components/saved). */
export const cardStore = createSavedStore<MyCard>({ key: 'antojo:tarjetas', collection: 'antojo_cards', parse: parseCardBook });

export const useCardBook = (): CardBook => useSaved(cardStore);

/** Their ids as one text: what the cookie of /buscar holds. */
export const chosenCards = (): string => cardsCookie(cardStore.get().items.map(({ id }) => id));

const KnownCards = createContext('');

/** Under it, the first render already has the cards the server read from the cookie (/buscar): prices do not change as the page loads. */
export function WithCards({ cards, children }: { cards: string; children: ReactNode }) {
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

/** What the cookie holds; readable on /buscar only. */
export function writtenCards(): string {
  const found = document.cookie.split('; ').find((pair) => pair.startsWith(`${CARDS_COOKIE}=`));
  return found?.slice(CARDS_COOKIE.length + 1) ?? '';
}
