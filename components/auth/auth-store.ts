'use client';

import { useSyncExternalStore } from 'react';
import { favoriteStore } from '@/components/favorites/favorite-store';
import { startFavoriteSync, type FavoriteSync } from '@/components/favorites/favorite-sync';
import { addressStore } from '@/components/address/address-store';
import { EMPTY_BOOK, parseBook, resolveSync, toStored, type AddressBook } from '@/lib/addresses';
import { track } from '@/lib/analytics';
import { EMPTY_FAVORITES } from '@/lib/favorites';
import { loadFirebase, type FirebaseServices } from './firebase';

/**
 * Sign-in with Google and the account copy of the address book and the favorites.
 *
 * Signed in, the book lives in Firestore at antojo_users/{uid} (firestore.rules
 * lets each visitor touch only their own document) and every change on this
 * device is written there; the favorites have their own document
 * (components/favorites/favorite-sync.ts). Signing out clears this device's copy, which may
 * be a shared computer; the account keeps it.
 */

export interface AccountUser {
  uid: string;
  name: string | null;
  email: string | null;
  photo: string | null;
}

interface SignedIn {
  status: 'signed-in';
  user: AccountUser;
  /** The account did not take the last change of the addresses, or of the favorites. */
  syncError?: boolean;
  favoritesError?: boolean;
  /** Signing out now would lose favorites the account does not have: the panel asks. */
  unsaved?: boolean;
}

export type AuthState = { status: 'unknown' } | { status: 'signed-out'; error?: string } | { status: 'working' } | SignedIn;

/** Set while an account is signed in here, so the next visit loads Firebase to restore it. */
const SESSION_KEY = 'antojo:sesion';
/** Accounts whose book already merged with this device's (see resolveSync). */
const SYNCED_KEY = 'antojo:sincronizado';
const WRITE_DELAY_MS = 800;

const listeners = new Set<() => void>();
let state: AuthState = { status: 'unknown' };
let started = false;
let stopSync: (() => void) | null = null;
let favoriteSync: FavoriteSync | null = null;

function stopSyncing() {
  stopSync?.();
  stopSync = null;
  favoriteSync?.stop();
  favoriteSync = null;
}

/** The account did not take a change: the panel says so. */
function syncFailed() {
  if (state.status === 'signed-in') setState({ ...state, syncError: true });
}

function setState(next: AuthState) {
  state = next;
  for (const listener of listeners) listener();
}

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function syncedHere(uid: string): boolean {
  return (storage()?.getItem(SYNCED_KEY) ?? '').split(',').includes(uid);
}

function markSynced(uid: string) {
  const ids = new Set((storage()?.getItem(SYNCED_KEY) ?? '').split(',').filter(Boolean));
  ids.add(uid);
  storage()?.setItem(SYNCED_KEY, [...ids].join(','));
}

async function startSync(services: FirebaseServices, user: AccountUser) {
  const { db, firestore } = services;
  const ref = firestore.doc(db, 'antojo_users', user.uid);
  const write = (book: AddressBook) => firestore.setDoc(ref, { ...toStored(book), updatedAt: firestore.serverTimestamp() });
  let applying = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    const snapshot = await firestore.getDoc(ref);
    const remote = snapshot.exists() ? parseBook(snapshot.data()) : null;
    const book = resolveSync(addressStore.get(), remote, !syncedHere(user.uid));
    applying = true;
    addressStore.set(book);
    applying = false;
    if (!remote || remote !== book) await write(book);
    markSynced(user.uid);
  } catch {
    applying = false;
    syncFailed();
  }

  const unsubscribe = addressStore.subscribe(() => {
    if (applying) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      write(addressStore.get()).catch(syncFailed);
    }, WRITE_DELAY_MS);
  });
  stopSync = () => {
    clearTimeout(timer);
    unsubscribe();
  };
}

/** Starts listening to Firebase Auth once; restores a session and keeps the book in sync. */
async function start(): Promise<FirebaseServices> {
  const services = await loadFirebase();
  if (started) return services;
  started = true;
  services.authModule.onAuthStateChanged(services.auth, (firebaseUser) => {
    stopSyncing();
    if (!firebaseUser) {
      storage()?.removeItem(SESSION_KEY);
      if (state.status !== 'working') setState({ status: 'signed-out' });
      return;
    }
    const user: AccountUser = { uid: firebaseUser.uid, name: firebaseUser.displayName, email: firebaseUser.email, photo: firebaseUser.photoURL };
    storage()?.setItem(SESSION_KEY, '1');
    setState({ status: 'signed-in', user });
    void startSync(services, user);
    favoriteSync = startFavoriteSync(services, user.uid, (saved) => {
      if (state.status !== 'signed-in' || (!state.unsaved && Boolean(state.favoritesError) !== saved)) return;
      setState({ ...state, favoritesError: !saved, unsaved: saved ? false : state.unsaved });
    });
  });
  return services;
}

/** Called once after the page loads: restores a session only if this browser had one. */
export function bootAuth() {
  if (state.status !== 'unknown') return;
  if (storage()?.getItem(SESSION_KEY) !== '1') {
    setState({ status: 'signed-out' });
    return;
  }
  const run = () =>
    start().catch(() => {
      setState({ status: 'signed-out' });
    });
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 3000 });
  else setTimeout(run, 1500);
}

const MESSAGES: Record<string, string> = {
  'auth/popup-blocked': 'El navegador bloqueó la ventana de Google. Permití las ventanas emergentes para este sitio y probá de nuevo.',
  'auth/network-request-failed': 'No hay conexión. Probá de nuevo en un rato.',
  'auth/unauthorized-domain': 'Este sitio todavía no puede iniciar sesión con Google.',
};

export async function signIn() {
  setState({ status: 'working' });
  try {
    const services = await start();
    const provider = new services.authModule.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    await services.authModule.signInWithPopup(services.auth, provider);
    track({ name: 'login', params: { method: 'google' } });
  } catch (error) {
    const code = (error as { code?: string }).code ?? '';
    const quiet = code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request';
    setState({ status: 'signed-out', error: quiet ? undefined : (MESSAGES[code] ?? 'No pudimos iniciar sesión. Probá de nuevo.') });
  }
}

/**
 * Signs out and clears this device's copy. When the account could not take
 * some favorite it stops and says so (`unsaved`): `discard` goes on anyway.
 */
export async function signOut({ discard = false } = {}) {
  // A heart tapped a moment ago may still be on its way; do not wait long for it.
  await Promise.race([favoriteSync?.flush(), new Promise((resolve) => setTimeout(resolve, 3000))]);
  if (!discard && state.status === 'signed-in' && favoriteStore.get().pending.length > 0) {
    setState({ ...state, unsaved: true });
    return;
  }
  const services = await loadFirebase();
  stopSyncing();
  await services.authModule.signOut(services.auth);
  addressStore.set(EMPTY_BOOK);
  favoriteStore.set(EMPTY_FAVORITES);
  setState({ status: 'signed-out' });
}

const serverSnapshot: AuthState = { status: 'unknown' };

export function useAuth(): AuthState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => serverSnapshot,
  );
}
