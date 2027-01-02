'use client';

import type { FirebaseServices } from '@/components/auth/firebase';
import { cardStore } from '@/components/cards/cards-store';
import { favoriteStore } from '@/components/favorites/favorite-store';
import { ownTopList } from '@/components/my-tops/own-top-store';
import { triedStore } from '@/components/my-tops/tried-store';
import { MAX_FAVORITES } from '@/lib/favorites';
import { MAX_CARDS } from '@/lib/my-cards';
import { MAX_TRIED } from '@/lib/tried';
import { startSavedSync, type SavedSync } from './saved-sync';

/** Every list the account keeps. A new one: its store, a line in each function here and its document in firestore.rules. */
const stores = [favoriteStore, triedStore, ownTopList.store, cardStore];

export interface SavedLists {
  stop: () => void;
  flush: () => Promise<void>;
}

/** Mirrors them all while someone is signed in. `onResult`: whether the account has everything. */
export function startSavedLists(services: FirebaseServices, uid: string, onResult: (saved: boolean) => void): SavedLists {
  const failed = new Set<string>();
  const report = (list: string) => (saved: boolean) => {
    if (saved) failed.delete(list);
    else failed.add(list);
    onResult(failed.size === 0);
  };
  const syncs: SavedSync[] = [
    startSavedSync(services, uid, { store: favoriteStore, max: MAX_FAVORITES }, report('favorites')),
    startSavedSync(services, uid, { store: triedStore, max: MAX_TRIED }, report('tried')),
    startSavedSync(services, uid, ownTopList, report('tops')),
    startSavedSync(services, uid, { store: cardStore, max: MAX_CARDS }, report('cards')),
  ];
  return {
    stop: () => syncs.forEach((sync) => sync.stop()),
    flush: async () => void (await Promise.all(syncs.map((sync) => sync.flush()))),
  };
}

/** Something here has not reached the account. */
export const unsavedLists = (): boolean => stores.some((store) => store.get().pending.length > 0);

/** Clears the lists the account has whole; one with something it lacks stays, or that would be lost. */
export function clearSyncedLists(): void {
  for (const store of stores) if (store.get().pending.length === 0) store.clear();
}

export function clearSavedLists(): void {
  for (const store of stores) store.clear();
}
