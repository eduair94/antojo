'use client';

import { useSyncExternalStore } from 'react';
import type { SavedBook, SavedItem } from '@/lib/saved-list';

/**
 * A saved list (lib/saved-list.ts) in this browser's localStorage, shared by
 * every component that shows it through one external store. It works without an
 * account; signing in mirrors it there (saved-sync.ts).
 */
export interface SavedStore<T extends SavedItem> {
  /** Name of its document's collection in the account: <collection>/{uid}. */
  collection: string;
  parse: (value: unknown) => SavedBook<T>;
  get: () => SavedBook<T>;
  set: (book: SavedBook<T>) => void;
  clear: () => void;
  subscribe: (listener: () => void) => () => void;
}

const EMPTY: SavedBook<never> = { items: [], pending: [] };

export function createSavedStore<T extends SavedItem>({ key, collection, parse }: { key: string; collection: string; parse: (value: unknown) => SavedBook<T> }): SavedStore<T> {
  const listeners = new Set<() => void>();
  let current: SavedBook<T> | null = null;
  /** What the browser held when `current` was read or written. */
  let raw: string | null = null;

  const stored = (): string | null => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  /** `current`, read again when another tab changed it: with nobody subscribed here, no event says so. */
  const load = (): SavedBook<T> => {
    const now = stored();
    if (current && now === raw) return current;
    raw = now;
    try {
      current = parse(JSON.parse(now ?? 'null'));
    } catch {
      current = EMPTY;
    }
    return current;
  };
  const notify = () => {
    for (const listener of listeners) listener();
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key !== key) return;
    load();
    notify();
  };
  const store: SavedStore<T> = {
    collection,
    parse,
    get: () => (current && listeners.size ? current : load()),
    set: (book) => {
      if (book === current) return;
      current = book;
      try {
        localStorage.setItem(key, JSON.stringify(book));
      } catch {
        // Private mode or full storage: the list still works for this visit.
      }
      raw = stored();
      notify();
    },
    clear: () => store.set(EMPTY),
    subscribe: (listener) => {
      if (!listeners.size) {
        window.addEventListener('storage', onStorage);
        load();
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (!listeners.size) window.removeEventListener('storage', onStorage);
      };
    },
  };
  return store;
}

/** The list; empty on the server and on the first client render. */
export function useSaved<T extends SavedItem>(store: SavedStore<T>): SavedBook<T> {
  return useSyncExternalStore(store.subscribe, store.get, () => EMPTY);
}

const never = () => () => {};

/** False on the server and on the first client render, when no list is known yet: show a skeleton, not "you have none". */
export function useListsReady(): boolean {
  return useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
}
