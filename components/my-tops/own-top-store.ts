'use client';

import { loadFirebase, type FirebaseServices } from '@/components/auth/firebase';
import { createSavedStore, useSaved } from '@/components/saved/saved-store';
import { plain, type SyncedList, type Transaction } from '@/components/saved/saved-sync';
import { track } from '@/lib/analytics';
import {
  cleanText,
  freeSlots,
  MAX_ENTRIES,
  MAX_OWN_TOPS,
  parseOwnTopBook,
  resolveOwnTops,
  shareProblem,
  slotId,
  STORED_TOPS,
  TOP_TEXT,
  topId,
  toPublic,
  type OwnTop,
  type OwnTopBook,
  type TopPick,
} from '@/lib/own-tops';
import { dropItem, putItem, settleItems } from '@/lib/saved-list';

/**
 * The visitor's own tops, kept here and in the account (components/saved), and
 * the public copy of the ones they share (firestore.rules, antojo_shared_tops).
 * Private list and public copy always change in one transaction, so a top never
 * says it is private while its page is up.
 */
const store = createSavedStore<OwnTop>({ key: 'antojo:mis-tops', collection: 'antojo_own_tops', parse: parseOwnTopBook });

export const useOwnTops = (): OwnTopBook => useSaved(store);

const SHARED = 'antojo_shared_tops';

/** The public copies of tops that are no longer in the list. A transaction reads before it writes, so this only reads. */
async function leftOver(transaction: Transaction, { services, uid, account, merged }: { services: FirebaseServices; uid: string; account: OwnTop[]; merged: OwnTop[] }) {
  const { db, firestore } = services;
  const kept = new Set(merged.map(({ id }) => id));
  const found = [];
  for (const { id, shared } of account) {
    if (!shared || kept.has(id)) continue;
    const ref = firestore.doc(db, SHARED, await slotId(uid, shared.slot));
    const copy = (await transaction.get(ref)).data();
    // One taken down by the site's owner stays where it is, hidden.
    if (copy?.key === id && copy.hidden !== true) found.push(ref);
  }
  return found;
}

export const ownTopList: SyncedList<OwnTop> = {
  store,
  max: STORED_TOPS,
  // Titles and notes are typed: one write when the typing stops, not one per word.
  delay: 2500,
  resolve: resolveOwnTops,
  alongside: async (transaction, change) => {
    for (const ref of await leftOver(transaction, change)) transaction.delete(ref);
  },
};

export const canCreate = (book: OwnTopBook): boolean => book.items.length < MAX_OWN_TOPS;

/** Where a new top came from (analytics). */
export type TopOrigin = 'empty' | 'ranking' | 'tried' | 'shared';

/** A new top, with what it starts from. Null when there is no room for another. */
export function createTop(from: TopOrigin, title = '', entries: readonly TopPick[] = []): string | null {
  const book = store.get();
  if (!canCreate(book)) return null;
  const id = topId(crypto.getRandomValues(new Uint8Array(10)));
  const top: OwnTop = { id, title: cleanText(title, TOP_TEXT.title), entries: entries.slice(0, MAX_ENTRIES), savedAt: Date.now() };
  store.set(putItem(book, top, STORED_TOPS));
  track({ name: 'own_top', params: { action: 'create', from, entries: top.entries.length } });
  return id;
}

/** Changes a top; nothing when it is gone (deleted in another tab). */
export function changeTop(id: string, change: (top: OwnTop) => Partial<Pick<OwnTop, 'title' | 'intro' | 'entries'>>): void {
  const book = store.get();
  const top = book.items.find((item) => item.id === id);
  if (top) store.set(putItem(book, { ...top, ...change(top), savedAt: Date.now() }, STORED_TOPS));
}

/** Deletes it here; the account drops its public page with it. */
export function deleteTop(id: string): void {
  store.set(dropItem(store.get(), id));
  track({ name: 'own_top', params: { action: 'delete' } });
}

/** Puts back a deleted top as it was. Its page is not: the account takes it as a private one. */
export function restoreTop({ shared: _, ...top }: OwnTop): void {
  store.set(putItem(store.get(), { ...top, savedAt: Date.now() }, STORED_TOPS));
}

export type ShareOutcome = { ok: true } | { ok: false; error: string };

/** A problem the person can act on, told as it is. */
class ShareError extends Error {}

const OFFLINE = 'No pudimos llegar a tu cuenta. Tu top sigue guardado acá: probá de nuevo en un rato.';

/** Brings the account and this device up to date and applies `change` to one top, all in one transaction. */
async function inAccount(
  id: string,
  change: (
    transaction: Transaction,
    context: { services: FirebaseServices; uid: string; top: OwnTop; merged: OwnTop[] },
  ) => Promise<{ shared: OwnTop['shared']; write: () => void }>,
): Promise<ShareOutcome> {
  try {
    const services = await loadFirebase();
    const { auth, db, firestore } = services;
    await auth.authStateReady();
    const uid = auth.currentUser?.uid;
    if (!uid) throw new ShareError('Ingresá con tu cuenta para compartir.');
    const ref = firestore.doc(db, store.collection, uid);
    const sent = store.get();
    const items = await firestore.runTransaction(db, async (transaction) => {
      const account = store.parse((await transaction.get(ref)).data()).items;
      const merged = resolveOwnTops(sent, account, STORED_TOPS);
      const top = merged.find((item) => item.id === id);
      if (!top) throw new ShareError('Este top ya no está en tu cuenta.');
      const orphans = await leftOver(transaction, { services, uid, account, merged });
      const { shared, write } = await change(transaction, { services, uid, top, merged });
      const { shared: _, ...rest } = top;
      const next = merged.map((item) => (item === top ? { ...rest, ...(shared ? { shared } : {}) } : item));
      for (const orphan of orphans) transaction.delete(orphan);
      write();
      transaction.set(ref, { items: plain(next), updatedAt: firestore.serverTimestamp() });
      return next;
    });
    store.set(settleItems(sent, store.get(), items, STORED_TOPS, resolveOwnTops));
    return { ok: true };
  } catch (error) {
    if (!(error instanceof ShareError)) console.error('[tops]', (error as { code?: string }).code ?? error);
    return { ok: false, error: error instanceof ShareError ? error.message : OFFLINE };
  }
}

const TAKEN_DOWN = 'Retiramos este top de la vista pública. Si creés que es un error, escribinos desde «¿Algo para mejorar?».';

/** Publishes a top, or its changes, signed with `author`. */
export async function shareTop(id: string, author: string): Promise<ShareOutcome> {
  const outcome = await inAccount(id, async (transaction, { services, uid, top, merged }) => {
    const problem = shareProblem(top, author);
    if (problem) throw new ShareError(problem);
    const { db, firestore } = services;
    for (const slot of top.shared ? [top.shared.slot] : freeSlots(merged)) {
      const ref = firestore.doc(db, SHARED, await slotId(uid, slot));
      const there = (await transaction.get(ref)).data();
      const hidden = there?.hidden === true;
      if (hidden && (top.shared || there.key === id)) throw new ShareError(TAKEN_DOWN);
      // The slot of one that was taken down is lost to the account.
      if (hidden) continue;
      const copy = toPublic(top, slot, author);
      return {
        shared: { slot, author: copy.author, version: top.savedAt },
        write: () => void transaction.set(ref, { ...plain(copy), updatedAt: firestore.serverTimestamp() }),
      };
    }
    throw new ShareError('Ya compartís todos los tops que se pueden a la vez. Dejá de compartir uno para publicar este.');
  });
  if (outcome.ok) track({ name: 'own_top', params: { action: 'share' } });
  return outcome;
}

/** Takes the page of a top down; the top stays, private. */
export async function unshareTop(id: string): Promise<ShareOutcome> {
  const outcome = await inAccount(id, async (transaction, { services, uid, top }) => {
    if (!top.shared) return { shared: undefined, write: () => {} };
    const ref = services.firestore.doc(services.db, SHARED, await slotId(uid, top.shared.slot));
    const copy = (await transaction.get(ref)).data();
    const mine = copy?.key === id && copy.hidden !== true;
    return { shared: undefined, write: () => (mine ? void transaction.delete(ref) : undefined) };
  });
  if (outcome.ok) track({ name: 'own_top', params: { action: 'unshare' } });
  return outcome;
}

/** The public address of a shared top of the account signed in here. */
export async function sharedAddressOf(top: OwnTop): Promise<string | null> {
  const { auth } = await loadFirebase();
  await auth.authStateReady();
  const uid = auth.currentUser?.uid;
  return uid && top.shared ? `${await slotId(uid, top.shared.slot)}-${top.id}` : null;
}
