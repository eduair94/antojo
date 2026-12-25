'use client';

import { useSyncExternalStore } from 'react';
import { EMPTY_FAVORITES, parseFavoriteBook, type FavoriteBook } from '@/lib/favorites';

/**
 * The visitor's favorites, kept in this browser (localStorage) and shared by
 * every heart, the header's counter and /favoritos through one external
 * store, like the address book. They work without an account; signing in
 * mirrors them there (favorite-sync.ts).
 */

const KEY = 'antojo:favoritos';
const listeners = new Set<() => void>();
let current: FavoriteBook | null = null;

function load(): FavoriteBook {
  try {
    return parseFavoriteBook(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return EMPTY_FAVORITES;
  }
}

function notify() {
  for (const listener of listeners) listener();
}

function onStorage(event: StorageEvent) {
  if (event.key !== KEY) return;
  current = load();
  notify();
}

export const favoriteStore = {
  get(): FavoriteBook {
    current ??= load();
    return current;
  },
  set(book: FavoriteBook) {
    if (book === current) return;
    current = book;
    try {
      localStorage.setItem(KEY, JSON.stringify(book));
    } catch {
      // Private mode or full storage: the list still works for this visit.
    }
    notify();
  },
  subscribe(listener: () => void) {
    if (!listeners.size) window.addEventListener('storage', onStorage);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      if (!listeners.size) window.removeEventListener('storage', onStorage);
    };
  },
};

/** The list; empty on the server and on the first client render. */
export function useFavorites(): FavoriteBook {
  return useSyncExternalStore(favoriteStore.subscribe, favoriteStore.get, () => EMPTY_FAVORITES);
}
