import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import { collection, connectFirestoreEmulator, deleteDoc, doc, getDoc, getDocs, getFirestore, serverTimestamp, setDoc, Timestamp, type Firestore } from 'firebase/firestore/lite';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FIREBASE_CONFIG } from '@/lib/firebase-config';
import { MAX_FAVORITES } from '@/lib/favorites';
import { MAX_CARDS } from '@/lib/my-cards';
import { MAX_ENTRIES, MAX_SHARED, slotId, STORED_TOPS, toPublic, type OwnTop } from '@/lib/own-tops';
import { MAX_TRIED } from '@/lib/tried';

/**
 * firestore.rules against the Firestore emulator. It runs with
 * `npm run test:rules`, which starts the emulator (it needs Java 21) and sets
 * FIRESTORE_EMULATOR_HOST; without it, as in CI, there is nothing to ask.
 */
/** The site's own sharing code, on the emulator (components/my-tops/own-top-store.ts). */
const services = vi.hoisted(() => ({ current: null as unknown }));
vi.mock('@/components/auth/firebase', () => ({ loadFirebase: async () => services.current }));

const EMULATOR = process.env.FIRESTORE_EMULATOR_HOST;
const PROJECT = FIREBASE_CONFIG.projectId;

const apps: FirebaseApp[] = [];
function as(uid: string | null, verified = true): Firestore {
  const app = initializeApp({ projectId: PROJECT, apiKey: 'emulator' }, `${uid}-${apps.length}`);
  apps.push(app);
  const db = getFirestore(app);
  const [host, port] = EMULATOR!.split(':');
  connectFirestoreEmulator(db, host, Number(port), uid ? { mockUserToken: { sub: uid, email_verified: verified } } : {});
  return db;
}

const DOCUMENTS = `http://${EMULATOR}/v1/projects/${PROJECT}/databases/(default)/documents`;
/** What scripts/hide-shared-top.sh does: past the rules. */
const hide = (id: string, hidden: boolean) =>
  fetch(`${DOCUMENTS}/antojo_shared_tops/${id}?updateMask.fieldPaths=hidden`, {
    method: 'PATCH',
    headers: { authorization: 'Bearer owner', 'content-type': 'application/json' },
    body: JSON.stringify({ fields: { hidden: { booleanValue: hidden } } }),
  });

const top = (entries = 2): OwnTop => ({
  id: 'abcdefghij',
  title: 'Mis pizzas',
  savedAt: 1,
  entries: Array.from({ length: entries }, (_, index) => ({
    name: `Lugar ${index}`,
    href: `/local/${index}`,
    detail: 'Montevideo',
    image: `https://pedidosya.dhmedia.io/image/${index}.jpg`,
    note: 'Rica',
  })),
});
const copy = (over: object = {}, entries = 2) => ({ ...toPublic(top(entries), 0, 'Ana'), updatedAt: serverTimestamp(), ...over });

const refused = (action: Promise<unknown>) => expect(action).rejects.toMatchObject({ code: 'permission-denied' });

describe.runIf(EMULATOR)('firestore.rules', () => {
  let ana: Firestore;
  let beto: Firestore;
  let nobody: Firestore;
  let id: string;
  beforeAll(async () => {
    [ana, beto, nobody] = [as('ana'), as('beto'), as(null)];
    id = await slotId('ana', 0);
  });
  beforeEach(async () => {
    await fetch(`http://${EMULATOR}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  });
  afterAll(() => Promise.all(apps.map((app) => deleteApp(app))));

  const shared = (db: Firestore, name = id) => doc(db, 'antojo_shared_tops', name);

  it.each([
    ['antojo_favorites', MAX_FAVORITES],
    ['antojo_tried', MAX_TRIED],
    ['antojo_own_tops', STORED_TOPS],
    ['antojo_cards', MAX_CARDS],
  ])('%s: only for its owner, a list of up to %i and a date', async (list, most) => {
    const body = { items: [{ id: 'x' }], updatedAt: serverTimestamp() };
    await setDoc(doc(ana, list, 'ana'), body);
    expect((await getDoc(doc(ana, list, 'ana'))).exists()).toBe(true);
    await refused(getDoc(doc(beto, list, 'ana')));
    await refused(getDoc(doc(nobody, list, 'ana')));
    await refused(setDoc(doc(beto, list, 'ana'), body));
    // Made with a password on somebody's email before they came: it can neither read nor leave anything.
    const unproven = as('ana', false);
    await refused(setDoc(doc(unproven, list, 'ana'), body));
    await refused(getDoc(doc(unproven, list, 'ana')));
    await refused(setDoc(doc(ana, list, 'ana'), { ...body, more: 1 }));
    // The limit of the code and the one of the rules are the same number.
    await setDoc(doc(ana, list, 'ana'), { ...body, items: Array.from({ length: most }, () => 0) });
    await refused(setDoc(doc(ana, list, 'ana'), { ...body, items: Array.from({ length: most + 1 }, () => 0) }));
    await deleteDoc(doc(ana, list, 'ana'));
  });

  it('a shared top is read by anybody with its address, and nobody can list them', async () => {
    await setDoc(shared(ana), copy());
    expect((await getDoc(shared(nobody))).data()).toMatchObject({ title: 'Mis pizzas', author: 'Ana' });
    await refused(getDocs(collection(nobody, 'antojo_shared_tops')));
    await refused(getDocs(collection(ana, 'antojo_shared_tops')));
    expect((await getDoc(shared(nobody, 'f'.repeat(20)))).exists()).toBe(false);
  });

  it('is written and deleted only by the account its address comes from', async () => {
    await refused(setDoc(shared(beto), copy()));
    await refused(setDoc(shared(nobody), copy()));
    // An account that never proved an email (anonymous, a password made through Firebase's API).
    await refused(setDoc(shared(as('ana', false)), copy()));
    await setDoc(shared(ana), copy());
    await refused(setDoc(shared(beto), copy()));
    await refused(deleteDoc(shared(beto)));
    await refused(deleteDoc(shared(nobody)));
    await setDoc(shared(ana), copy({ title: 'Otro' }));
    await deleteDoc(shared(ana));
    expect((await getDoc(shared(nobody))).exists()).toBe(false);
  });

  it('there are ten per account', async () => {
    await setDoc(shared(ana, await slotId('ana', MAX_SHARED - 1)), copy({ slot: MAX_SHARED - 1 }));
    await refused(setDoc(shared(ana, await slotId('ana', MAX_SHARED)), copy({ slot: MAX_SHARED })));
    // The slot it says must be the one of its address, or one account could hold any number.
    await refused(setDoc(shared(ana, await slotId('ana', 1)), copy({ slot: 0 })));
    await refused(setDoc(shared(ana, 'any-address'), copy()));
  });

  it('holds what the site writes, up to its longest', async () => {
    const longest = {
      ...copy({}, MAX_ENTRIES),
      title: 'x'.repeat(80),
      intro: 'x'.repeat(280),
      author: 'x'.repeat(40),
      entries: Array.from({ length: MAX_ENTRIES }, (_, index) => ({
        name: `${index}`.padEnd(120, 'x'),
        href: `/restaurante/${'x'.repeat(160)}`,
        detail: 'x'.repeat(120),
        image: 'x'.repeat(400),
        note: 'x'.repeat(160),
      })),
    };
    await setDoc(shared(ana), longest);
    await setDoc(shared(ana), longest);
  });

  it.each([
    ['a long title', { title: 'x'.repeat(81) }],
    ['no title', { title: '' }],
    ['a long intro', { intro: 'x'.repeat(281) }],
    ['a long name', { author: 'x'.repeat(41) }],
    ['a name that is not text', { author: { email: 'ana@example.com' } }],
    ['one entry', { entries: [{ name: 'Uno' }] }],
    ['21 entries', { entries: Array.from({ length: MAX_ENTRIES + 1 }, () => ({ name: 'x' })) }],
    ['an entry that is not one', { entries: [{ name: 'Uno' }, 'dos'] }],
    ['a last entry that is too long', { entries: [...Array.from({ length: MAX_ENTRIES - 1 }, () => ({ name: 'x' })), { name: 'x', note: 'x'.repeat(1000) }] }],
    ['a field of its own', { email: 'ana@example.com' }],
    ['a field of its own in an entry', { entries: [{ name: 'Uno' }, { name: 'Dos', html: '<b>' }] }],
    ['a key that is no address', { key: '../../x' }],
    ['another date', { updatedAt: Timestamp.fromMillis(0) }],
    ['the mark of the site owner', { hidden: false }],
  ])('refuses %s', async (_, over) => {
    await refused(setDoc(shared(ana), copy(over)));
  });

  it('one taken down is seen only by its author, who cannot change it, delete it or bring it back', async () => {
    await setDoc(shared(ana), copy());
    expect((await hide(id, true)).status).toBe(200);
    await refused(getDoc(shared(nobody)));
    await refused(getDoc(shared(beto)));
    expect((await getDoc(shared(ana))).data()?.hidden).toBe(true);
    await refused(setDoc(shared(ana), copy()));
    await refused(deleteDoc(shared(ana)));
    await hide(id, false);
    expect((await getDoc(shared(nobody))).exists()).toBe(true);
    await setDoc(shared(ana), copy());
  });

  it('the addresses are for an account with a proven email', async () => {
    const book = { items: [], selectedId: null, updatedAt: serverTimestamp() };
    await setDoc(doc(ana, 'antojo_users', 'ana'), book);
    expect((await getDoc(doc(ana, 'antojo_users', 'ana'))).exists()).toBe(true);
    await refused(setDoc(doc(as('ana', false), 'antojo_users', 'ana'), book));
    await refused(getDoc(doc(as('ana', false), 'antojo_users', 'ana')));
  });

  it('the site shares another top when the first place of the account was taken down', async () => {
    const firestore = await import('firebase/firestore/lite');
    services.current = { db: ana, firestore, auth: { authStateReady: async () => {}, currentUser: { uid: 'ana' } } };
    const { createTop, deleteTop, ownTopList, shareTop, unshareTop } = await import('@/components/my-tops/own-top-store');
    const { entries } = top();
    const first = createTop('empty', 'Mis pizzas', entries)!;
    expect(await shareTop(first, 'Ana')).toEqual({ ok: true });
    await hide(id, true);
    expect(await shareTop(first, 'Ana')).toMatchObject({ ok: false, error: expect.stringContaining('Retiramos') });
    // Deleted here: its hidden copy is read, not written, and Firestore verifies that read against the rules.
    deleteTop(first);
    const second = createTop('empty', 'Mis ramen', entries)!;
    expect(await shareTop(second, 'Ana')).toEqual({ ok: true });
    expect(ownTopList.store.get().items.find((item) => item.id === second)?.shared?.slot).toBe(1);
    expect((await getDoc(shared(nobody, await slotId('ana', 1)))).data()?.title).toBe('Mis ramen');
    // And again with the place free in the list but hidden there.
    const third = createTop('empty', 'Mis helados', entries)!;
    expect(await shareTop(third, 'Ana')).toEqual({ ok: true });
    await hide(await slotId('ana', 2), true);
    expect(await unshareTop(third)).toEqual({ ok: true });
    expect(ownTopList.store.get().items.find((item) => item.id === third)?.shared).toBeUndefined();
  });

  it('everything else stays closed', async () => {
    await refused(getDoc(doc(ana, 'other', 'x')));
    await refused(setDoc(doc(ana, 'other', 'x'), { a: 1 }));
  });
});
