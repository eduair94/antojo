'use client';

import type { FirebaseServices } from '@/components/auth/firebase';
import { parseFavorites, resolveFavorites, settleFavorites } from '@/lib/favorites';
import { favoriteStore } from './favorite-store';

const WRITE_DELAY_MS = 800;

export interface FavoriteSync {
  stop: () => void;
  /** Sends what is still pending now (before signing out clears this device). */
  flush: () => Promise<void>;
}

/**
 * Mirrors the favorites at antojo_favorites/{uid} (firestore.rules: each
 * visitor touches only their own). A document apart from the address book,
 * which older open pages overwrite whole. Each write reads the account first,
 * in a transaction, and sends only what changed here, so two devices adding
 * at once both keep theirs (`resolveFavorites`).
 */
export function startFavoriteSync({ db, firestore }: FirebaseServices, uid: string, onError: () => void): FavoriteSync {
  const ref = firestore.doc(db, 'antojo_favorites', uid);
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let queue = Promise.resolve();

  const exchange = async () => {
    if (stopped) return;
    const sent = favoriteStore.get();
    const merged = await firestore.runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(ref);
      const items = resolveFavorites(sent, parseFavorites(snapshot.data()?.items));
      // Through JSON: Firestore refuses undefined fields.
      if (sent.pending.length > 0) transaction.set(ref, { items: JSON.parse(JSON.stringify(items)), updatedAt: firestore.serverTimestamp() });
      return items;
    });
    if (!stopped) favoriteStore.set(settleFavorites(sent, favoriteStore.get(), merged));
  };
  /** One exchange at a time; a failed one leaves its changes pending for the next. */
  const sync = () => (queue = queue.then(exchange).catch(() => (stopped ? undefined : onError())));

  const unsubscribe = favoriteStore.subscribe(() => {
    if (favoriteStore.get().pending.length === 0) return;
    clearTimeout(timer);
    timer = setTimeout(sync, WRITE_DELAY_MS);
  });
  void sync();

  return {
    stop: () => {
      stopped = true;
      clearTimeout(timer);
      unsubscribe();
    },
    flush: async () => {
      clearTimeout(timer);
      if (favoriteStore.get().pending.length > 0) await sync();
    },
  };
}
