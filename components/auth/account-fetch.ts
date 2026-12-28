'use client';

import { loadFirebase } from './firebase';

export interface AccountAnswer {
  uid: string;
  response: Response;
  /** Whether that account is still the one signed in. */
  current: () => boolean;
}

/** A request to our own server with the session of whoever is signed in; null when nobody is. */
export async function accountFetch(path: string, init: { method?: string; headers?: Record<string, string>; body?: string } = {}): Promise<AccountAnswer | null> {
  const { auth } = await loadFirebase();
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) return null;
  const response = await fetch(path, { ...init, headers: { ...init.headers, authorization: `Bearer ${await user.getIdToken()}` } });
  return { uid: user.uid, response, current: () => auth.currentUser?.uid === user.uid };
}
