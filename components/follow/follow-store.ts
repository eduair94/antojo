'use client';

import { useSyncExternalStore } from 'react';
import { loadFirebase } from '@/components/auth/firebase';
import type { FollowBookView } from '@/lib/follow/view';
import { forgetVisits } from './visit-store';

/**
 * What the account follows, as this browser knows it. The list lives on our
 * server (lib/follow/api.ts); here is a copy of the ids, so a button says
 * "Siguiendo" at once and a page view asks the server nothing. The whole book is
 * read when an account comes in, on /avisos and with every change.
 */

const KEY = 'antojo:avisos';

interface Known {
  uid: string;
  ids: readonly string[];
}

export interface FollowState {
  ids: readonly string[];
  /** Null until it is asked for. */
  book: FollowBookView | null;
}

const NOTHING: FollowState = { ids: [], book: null };
const listeners = new Set<() => void>();
let state: FollowState | null = null;
let owner: string | null = null;

function stored(): Known | null {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Known | null;
    return value && typeof value.uid === 'string' && Array.isArray(value.ids) ? value : null;
  } catch {
    return null;
  }
}

function current(): FollowState {
  if (!state) {
    const known = stored();
    owner = known?.uid ?? null;
    state = { ids: known?.ids ?? [], book: null };
  }
  return state;
}

function set(next: FollowState, uid: string | null) {
  state = next;
  owner = uid;
  try {
    if (uid) localStorage.setItem(KEY, JSON.stringify({ uid, ids: next.ids } satisfies Known));
    else localStorage.removeItem(KEY);
  } catch {
    // Without storage the buttons know it for this visit only.
  }
  for (const listener of listeners) listener();
}

function onStorage(event: StorageEvent) {
  if (event.key !== KEY) return;
  const known = stored();
  owner = known?.uid ?? null;
  state = { ids: known?.ids ?? [], book: null };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  if (!listeners.size) window.addEventListener('storage', onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) window.removeEventListener('storage', onStorage);
  };
}

const useFollowState = () => useSyncExternalStore(subscribe, current, () => NOTHING);

export const useFollowing = (id: string): boolean => useFollowState().ids.includes(id);
export const useFollowBook = (): FollowBookView | null => useFollowState().book;

export type Answer = { ok: true; book: FollowBookView } | { ok: false; error: string };

const OFFLINE = 'No pudimos conectarnos. Probá de nuevo en un rato.';

/** One request with the account's session; every answer is the whole book. */
async function ask(method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', body?: object, path = ''): Promise<Answer> {
  try {
    const { auth } = await loadFirebase();
    await auth.authStateReady();
    const user = auth.currentUser;
    if (!user) return { ok: false, error: 'Ingresá de nuevo a tu cuenta.' };
    const response = await fetch(`/api/seguir${path}`, {
      method,
      headers: { authorization: `Bearer ${await user.getIdToken()}`, ...(body ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const answer = (await response.json()) as FollowBookView & { error?: string };
    if (!response.ok) return { ok: false, error: answer.error ?? OFFLINE };
    // Signed out while it was on its way: this device keeps nothing.
    if (auth.currentUser?.uid === user.uid) set({ ids: answer.follows.map(({ id }) => id), book: answer }, user.uid);
    return { ok: true, book: answer };
  } catch {
    return { ok: false, error: OFFLINE };
  }
}

export const loadFollows = () => ask('GET');
/** `instead`: what it takes the place of (the same dish in another city). */
export const follow = (id: string, instead?: string) => ask('POST', { id, ...(instead ? { instead } : {}) });
export const unfollow = (id: string) => ask('DELETE', { id });
export const setNotices = (how: { mail?: boolean; paused?: boolean }) => ask('PATCH', how);
/** Everything the account follows, with its email and its browsers: what our server knows of it. */
export const deleteFollows = () => ask('DELETE', { all: true });
export const addBrowser = (subscription: PushSubscriptionJSON) => ask('PUT', subscription, '/push');
export const removeBrowser = (endpoint: string) => ask('DELETE', { endpoint }, '/push');

/** This browser's push subscription (components/follow/push.ts turns it on). Here with what signing out needs: no file to load when there is no connection. */
export const subscription = async (): Promise<PushSubscription | null> => {
  if (!('serviceWorker' in navigator)) return null;
  return (await (await navigator.serviceWorker.getRegistration('/'))?.pushManager?.getSubscription()) ?? null;
};

export async function turnOffPush(): Promise<Answer | null> {
  const known = await subscription().catch(() => null);
  if (!known) return null;
  // The browser first, without waiting for our server: it may not hear, and then the push service tells it that this one is gone.
  const [answer] = await Promise.all([removeBrowser(known.endpoint), known.unsubscribe().catch(() => false)]);
  return answer;
}

/** An account came in on this device (auth-store): read what it follows, once. */
export function enterFollows(uid: string): void {
  current();
  if (owner !== uid) void loadFollows();
}

/** The account goes out: this device forgets what it follows and gets no more of its notices. Before the session ends. */
export async function leaveFollows(): Promise<void> {
  // Without connection nobody waits long to sign out, nor is kept in; the push service then drops the browser by itself.
  await Promise.race([turnOffPush().catch(() => null), new Promise((resolve) => setTimeout(resolve, 3000))]);
  forgetVisits();
  set(NOTHING, null);
}
