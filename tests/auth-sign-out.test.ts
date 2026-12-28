import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const user = { uid: 'ana', email: 'ana@example.com', displayName: null, photoURL: null, providerData: [] };
let change: (user: unknown) => void;
vi.mock('@/components/auth/firebase', () => ({
  loadFirebase: async () => ({
    auth: {},
    db: {},
    authModule: { onAuthStateChanged: (_: unknown, listener: typeof change) => void (change = listener) },
    // The account never answers: only what this browser does on its own is looked at.
    firestore: { doc: () => ({}), getDoc: () => new Promise(() => {}), runTransaction: () => new Promise(() => {}) },
  }),
}));

describe('signed out from another tab', () => {
  let disk: Map<string, string>;
  const items = (key: string) => JSON.parse(disk.get(key)!).items.length;
  beforeEach(async () => {
    const tried = (pending: string[]) => JSON.stringify({ items: [{ id: 'plato:/plato/ramen', name: 'Ramen', href: '/plato/ramen', savedAt: 1 }], pending });
    disk = new Map([
      ['antojo:sesion', '1'],
      ['antojo:probados', tried([])],
      ['antojo:mis-tops', JSON.stringify({ items: [{ id: 'abcdefghij', title: 'Mis pizzas', entries: [], savedAt: 1 }], pending: ['abcdefghij'] })],
    ]);
    const localStorage = {
      getItem: (key: string) => disk.get(key) ?? null,
      setItem: (key: string, value: string) => void disk.set(key, value),
      removeItem: (key: string) => void disk.delete(key),
    };
    vi.stubGlobal('localStorage', localStorage);
    vi.stubGlobal('window', { localStorage, addEventListener: () => {}, removeEventListener: () => {}, requestIdleCallback: (run: () => void) => run() });
    vi.stubGlobal('document', { addEventListener: () => {}, removeEventListener: () => {}, visibilityState: 'visible' });
    vi.resetModules();
    const { bootAuth } = await import('@/components/auth/auth-store');
    bootAuth();
    await vi.waitFor(() => expect(change).toBeTypeOf('function'));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('clears the lists the account has, and keeps what it does not have yet', () => {
    change(user);
    expect(items('antojo:probados')).toBe(1);
    change(null);
    expect(items('antojo:probados')).toBe(0);
    expect(items('antojo:mis-tops')).toBe(1);
  });

  it('touches nothing when no session was restored: that says nothing of the account', () => {
    change(null);
    expect(items('antojo:probados')).toBe(1);
  });
});
