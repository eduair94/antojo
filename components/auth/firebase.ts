'use client';

import { FIREBASE_CONFIG } from '@/lib/firebase-config';

/**
 * Firebase, loaded only when it is needed: when the visitor taps "Ingresar",
 * or on a later visit after they signed in. Visitors who never sign in do
 * not download it. Firestore is the "lite" build (plain reads and writes).
 */
async function init() {
  const [{ getApps, initializeApp }, authModule, firestore] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore/lite')]);
  const app = getApps()[0] ?? initializeApp(FIREBASE_CONFIG);
  const auth = authModule.getAuth(app);
  auth.languageCode = 'es';
  return { auth, authModule, db: firestore.getFirestore(app), firestore };
}

export type FirebaseServices = Awaited<ReturnType<typeof init>>;

let services: Promise<FirebaseServices> | null = null;

export function loadFirebase(): Promise<FirebaseServices> {
  services ??= init().catch((error) => {
    services = null;
    throw error;
  });
  return services;
}
