'use client';

import { useSyncExternalStore } from 'react';
import { enterFollows, leaveFollows } from '@/components/follow/follow-store';
import { addressStore } from '@/components/address/address-store';
import { clearSavedLists, clearSyncedLists, startSavedLists, unsavedLists, type SavedLists } from '@/components/saved/saved-lists';
import { EMPTY_BOOK, parseBook, resolveSync, toStored, type AddressBook } from '@/lib/addresses';
import { track } from '@/lib/analytics';
import { LINK_KEY, signInProblem, signInUrl } from '@/lib/sign-in';
import { loadFirebase, type FirebaseServices } from './firebase';

/**
 * Sign-in with Google or with a link sent by email, and the account copy of
 * the address book and the saved lists.
 *
 * Signed in, the book lives in Firestore at antojo_users/{uid} (firestore.rules
 * lets each visitor touch only their own document) and every change on this
 * device is written there; favorites, what was tried and the person's tops have
 * a document each (components/saved). Signing out clears this device's copy,
 * which may be a shared computer; the account keeps it.
 */

export interface AccountUser {
  uid: string;
  name: string | null;
  email: string | null;
  photo: string | null;
  /** Firebase's ids of the ways this account gets in ("google.com", "password" for the email link). */
  providers: string[];
}

interface SignedIn {
  status: 'signed-in';
  user: AccountUser;
  /** The account did not take the last change of the addresses, or of a saved list. */
  syncError?: boolean;
  listsError?: boolean;
  /** Signing out now would lose something the account does not have: the panel asks. */
  unsaved?: boolean;
}

export type SignInMethod = 'google' | 'email';

export type AuthState =
  | { status: 'unknown' }
  /** `sentTo`: a link is waiting in that mailbox. */
  | { status: 'signed-out'; error?: string; sentTo?: string }
  | { status: 'working'; method: SignInMethod }
  | SignedIn;

/** Set while an account is signed in here, so the next visit loads Firebase to restore it. */
const SESSION_KEY = 'antojo:sesion';
/** Accounts whose book already merged with this device's (see resolveSync). */
const SYNCED_KEY = 'antojo:sincronizado';
/** The address the last link went to, so opening it in this browser asks nothing. */
const EMAIL_KEY = 'antojo:correo-ingreso';
const WRITE_DELAY_MS = 800;

const listeners = new Set<() => void>();
let state: AuthState = { status: 'unknown' };
let started = false;
let stopSync: (() => void) | null = null;
let savedLists: SavedLists | null = null;

function stopSyncing() {
  stopSync?.();
  stopSync = null;
  savedLists?.stop();
  savedLists = null;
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
    addressStore.set(book, 'account');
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
      // Signed out from another tab, maybe one opened before the site had all these lists: they are the account's.
      if (state.status === 'signed-in') clearSyncedLists();
      // Not over a sign-in in progress, nor over "we sent you a link" or an error.
      if (state.status === 'unknown' || state.status === 'signed-in') setState({ status: 'signed-out' });
      return;
    }
    const user: AccountUser = {
      uid: firebaseUser.uid,
      name: firebaseUser.displayName,
      email: firebaseUser.email,
      photo: firebaseUser.photoURL,
      providers: firebaseUser.providerData.map(({ providerId }) => providerId),
    };
    storage()?.removeItem(EMAIL_KEY);
    storage()?.setItem(SESSION_KEY, '1');
    setState({ status: 'signed-in', user });
    void startSync(services, user);
    enterFollows(user.uid);
    savedLists = startSavedLists(services, user.uid, (saved) => {
      if (state.status !== 'signed-in' || (!state.unsaved && Boolean(state.listsError) !== saved)) return;
      setState({ ...state, listsError: !saved, unsaved: saved ? false : state.unsaved });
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

export async function signIn() {
  setState({ status: 'working', method: 'google' });
  try {
    const services = await start();
    const provider = new services.authModule.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    await services.authModule.signInWithPopup(services.auth, provider);
    track({ name: 'login', params: { method: 'google' } });
  } catch (error) {
    setState({ status: 'signed-out', error: signInProblem(error)?.text });
  }
}

/** Sends the link that signs in without a password; it lands on /ingresar and goes back to this page. */
export async function sendSignInLink(email: string) {
  setState({ status: 'working', method: 'email' });
  try {
    const { auth, authModule } = await start();
    const { origin, pathname, search } = window.location;
    await authModule.sendSignInLinkToEmail(auth, email, { url: signInUrl(origin, pathname + search), handleCodeInApp: true });
    storage()?.setItem(EMAIL_KEY, email);
    setState({ status: 'signed-out', sentTo: email });
    track({ name: 'login_link', params: { step: 'sent' } });
  } catch (error) {
    // Here an invalid address is a mistyped one, not another mailbox.
    const invalid = (error as { code?: string }).code === 'auth/invalid-email';
    setState({ status: 'signed-out', error: invalid ? 'Revisá el correo: parece incompleto.' : signInProblem(error)?.text });
    track({ name: 'login_link', params: { step: 'not_sent' } });
  }
}

/** Back to the form, to send the link again or to another address. */
export function forgetSentLink() {
  storage()?.removeItem(EMAIL_KEY);
  setState({ status: 'signed-out' });
}

export type LinkOutcome =
  | { status: 'signed-in' }
  /** Opened in another browser than the one that asked for it: say which email it went to. */
  | { status: 'needs-email'; error?: string }
  /** Someone is signed in here already: their lists must not end up in the other account. */
  /** `known`: whether we know the link went to another email. Asked for elsewhere, or used already, it may well be theirs. */
  | { status: 'other-account'; email: string; known: boolean }
  /** Not a sign-in link, already used or too old. */
  | { status: 'dead'; error: string }
  | { status: 'failed'; error: string };

/** The link of the email, wherever the page put it (hideLinkScript). */
function openedLink(): string {
  try {
    return window.sessionStorage.getItem(LINK_KEY) ?? window.location.href;
  } catch {
    return window.location.href;
  }
}

function dropLink() {
  try {
    window.sessionStorage.removeItem(LINK_KEY);
  } catch {
    // Nothing was kept.
  }
}

/** Signs in with the link this page was opened with. `typed`: the email the visitor confirmed. */
export async function finishSignInLink(typed?: string): Promise<LinkOutcome> {
  try {
    const { auth, authModule } = await start();
    await auth.authStateReady();
    const link = openedLink();
    if (!authModule.isSignInWithEmailLink(auth, link)) {
      return auth.currentUser ? { status: 'signed-in' } : { status: 'dead', error: 'Abrí esta página desde el enlace que te mandamos por correo.' };
    }
    const email = typed ?? storage()?.getItem(EMAIL_KEY) ?? undefined;
    const current = auth.currentUser?.email;
    if (current && email && current.toLowerCase() === email.toLowerCase()) {
      dropLink();
      return { status: 'signed-in' };
    }
    if (auth.currentUser) return { status: 'other-account', email: current ?? 'otra cuenta', known: Boolean(email) };
    if (!email) return { status: 'needs-email' };
    try {
      await authModule.signInWithEmailLink(auth, email, link);
    } catch (error) {
      const problem = signInProblem(error)!;
      track({ name: 'login_link', params: { step: 'failed' } });
      if ((error as { code?: string }).code === 'auth/invalid-email') return { status: 'needs-email', error: problem.text };
      if (!problem.needsNewLink) return { status: 'failed', error: problem.text };
      dropLink();
      return { status: 'dead', error: problem.text };
    }
    dropLink();
    track({ name: 'login', params: { method: 'email' } });
    return { status: 'signed-in' };
  } catch (error) {
    return { status: 'failed', error: signInProblem(error)?.text ?? 'No pudimos iniciar sesión. Probá de nuevo.' };
  }
}

/** Resolves once it is known whether someone is signed in: a session being restored takes a moment. */
export function whenAuthKnown(): Promise<AuthState> {
  bootAuth();
  if (state.status !== 'unknown') return Promise.resolve(state);
  return new Promise((resolve) => {
    const listener = () => {
      if (state.status === 'unknown') return;
      listeners.delete(listener);
      resolve(state);
    };
    listeners.add(listener);
  });
}

/**
 * Signs out and clears this device's copy. When the account could not take
 * something saved here it stops, says so (`unsaved`) and answers false: `discard` goes on anyway.
 */
export async function signOut({ discard = false } = {}): Promise<boolean> {
  // A heart tapped a moment ago may still be on its way; do not wait long for it.
  await Promise.race([savedLists?.flush(), new Promise((resolve) => setTimeout(resolve, 3000))]);
  if (!discard && state.status === 'signed-in' && unsavedLists()) {
    setState({ ...state, unsaved: true });
    return false;
  }
  const services = await loadFirebase();
  stopSyncing();
  // Before the session ends: our server only hears a signed-in account.
  await leaveFollows();
  await services.authModule.signOut(services.auth);
  addressStore.set(EMPTY_BOOK);
  clearSavedLists();
  setState({ status: 'signed-out' });
  return true;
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
