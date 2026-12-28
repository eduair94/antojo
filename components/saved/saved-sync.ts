'use client';

import type { FirebaseServices } from '@/components/auth/firebase';
import { resolveItems, settleItems, type SavedItem } from '@/lib/saved-list';
import type { SavedStore } from './saved-store';

const WRITE_DELAY_MS = 800;
/** Coming back to a page left open for longer reads the account again: what another device changed must not be overwritten from here. */
const STALE_MS = 60_000;

export type Transaction = Parameters<Parameters<FirebaseServices['firestore']['runTransaction']>[1]>[0];

/** What a list needs besides its store to live in the account. */
export interface SyncedList<T extends SavedItem> {
  store: SavedStore<T>;
  max: number;
  /** Milliseconds without changes before writing (texts being typed wait longer than a tap). */
  delay?: number;
  /** The list to keep, when the plain rule of lib/saved-list.ts is not enough. */
  resolve?: typeof resolveItems<T>;
  /** More writes that go with a change of the list, in the same transaction. */
  alongside?: (transaction: Transaction, change: { services: FirebaseServices; uid: string; account: T[]; merged: T[] }) => Promise<void>;
}

export interface SavedSync {
  stop: () => void;
  /** Sends what is still pending now (before signing out clears this device). */
  flush: () => Promise<void>;
}

/** Firestore refuses undefined fields: through JSON they are gone. */
export const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/**
 * Mirrors a list at <collection>/{uid} (firestore.rules: each visitor touches
 * only their own). One document per list, so an older open page never
 * overwrites a list it does not know. Each write reads the account first, in a
 * transaction, and sends only what changed here, so two devices adding at once
 * both keep theirs (`resolveItems`).
 */
export function startSavedSync<T extends SavedItem>(
  services: FirebaseServices,
  uid: string,
  { store, max, delay = WRITE_DELAY_MS, resolve = resolveItems, alongside }: SyncedList<T>,
  onResult: (saved: boolean) => void,
): SavedSync {
  const { db, firestore } = services;
  const ref = firestore.doc(db, store.collection, uid);
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let queue = Promise.resolve();
  let exchangedAt = 0;

  const exchange = async () => {
    if (stopped) return;
    const sent = store.get();
    const merged = await firestore.runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(ref);
      const account = store.parse(snapshot.data()).items;
      const items = resolve(sent, account, max);
      if (sent.pending.length > 0) {
        await alongside?.(transaction, { services, uid, account, merged: items });
        transaction.set(ref, { items: plain(items), updatedAt: firestore.serverTimestamp() });
      }
      return items;
    });
    if (stopped) return;
    exchangedAt = Date.now();
    store.set(settleItems(sent, store.get(), merged, max, resolve));
    onResult(true);
  };
  /** One exchange at a time; a failed one leaves its changes pending for the next. */
  const sync = () =>
    (queue = queue.then(exchange).catch(() => {
      // Only reading again, with nothing of theirs waiting: not a problem to tell them about.
      if (!stopped && (exchangedAt === 0 || store.get().pending.length > 0)) onResult(false);
    }));
  /** What waits goes when the connection or the visitor comes back, and when they leave: a deleted top must not stay public until the next visit. */
  const retry = () => {
    const back = document.visibilityState === 'visible' && Date.now() - exchangedAt > STALE_MS;
    if (store.get().pending.length === 0 && !back) return;
    clearTimeout(timer);
    void sync();
  };
  window.addEventListener('online', retry);
  document.addEventListener('visibilitychange', retry);

  const unsubscribe = store.subscribe(() => {
    if (store.get().pending.length === 0) return;
    clearTimeout(timer);
    timer = setTimeout(sync, delay);
  });
  void sync();

  return {
    stop: () => {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener('online', retry);
      document.removeEventListener('visibilitychange', retry);
      unsubscribe();
    },
    flush: async () => {
      clearTimeout(timer);
      if (store.get().pending.length > 0) await sync();
    },
  };
}
