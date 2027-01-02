'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { EMPTY_BOOK, parseBook, removeAddress, saveAddress, selectAddress, selectedAddress, updateAddress, type Address, type AddressBook } from '@/lib/addresses';

/**
 * The visitor's addresses, kept in this browser (localStorage) and shared by
 * every component through one external store. Other tabs see changes through
 * the storage event. Signing in (components/auth) merges this book with the
 * account's and writes the result back here.
 */

const KEY = 'antojo:direcciones';
const listeners = new Set<() => void>();
let current: AddressBook | null = null;
// Never stored. A late restore or another tab updating the book is not a new choice in this tab.
let source: 'choice' | 'edit' | 'account' | 'storage' = 'storage';

function load(): AddressBook {
  try {
    return parseBook(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return EMPTY_BOOK;
  }
}

function notify() {
  for (const listener of listeners) listener();
}

export const addressStore = {
  get(): AddressBook {
    current ??= load();
    return current;
  },
  source: () => source,
  set(book: AddressBook, from: typeof source = 'edit') {
    source = from;
    current = book;
    try {
      localStorage.setItem(KEY, JSON.stringify(book));
    } catch {
      // Private mode or full storage: the book still works for this visit.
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

function onStorage(event: StorageEvent) {
  if (event.key !== KEY) return;
  source = 'storage';
  current = load();
  notify();
}

const serverSnapshot = () => EMPTY_BOOK;

/** The book and its actions. Renders the empty book on the server and on the first client render. */
export function useAddressBook() {
  const book = useSyncExternalStore(addressStore.subscribe, addressStore.get, serverSnapshot);
  return {
    book,
    selected: selectedAddress(book),
    save: useCallback((address: Address) => addressStore.set(saveAddress(addressStore.get(), address), 'choice'), []),
    remove: useCallback((id: string) => addressStore.set(removeAddress(addressStore.get(), id)), []),
    update: useCallback((address: Address) => addressStore.set(updateAddress(addressStore.get(), address)), []),
    select: useCallback((id: string | null) => addressStore.set(selectAddress(addressStore.get(), id), 'choice'), []),
  };
}
