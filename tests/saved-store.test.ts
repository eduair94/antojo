import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSavedStore } from '@/components/saved/saved-store';
import { parseItems, parsePending, putItem, type SavedItem } from '@/lib/saved-list';

const toItem = (row: unknown) => row as SavedItem;
const parse = (value: unknown) => {
  const raw = (value ?? {}) as { items?: unknown; pending?: unknown };
  return { items: parseItems(raw.items, toItem, 10), pending: parsePending(raw.pending) };
};
/** One per tab: the same browser storage, each with its own memory. */
const tab = () => createSavedStore({ key: 'lista', collection: 'x', parse });
const ids = (store: ReturnType<typeof tab>) => store.get().items.map(({ id }) => id);

describe('a saved list open in two tabs', () => {
  let disk: Map<string, string>;
  beforeEach(() => {
    disk = new Map();
    vi.stubGlobal('localStorage', { getItem: (key: string) => disk.get(key) ?? null, setItem: (key: string, value: string) => void disk.set(key, value) });
    vi.stubGlobal('window', { addEventListener: () => {}, removeEventListener: () => {} });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('keeps what the other tab saved while this one showed no list', () => {
    const [a, b] = [tab(), tab()];
    const leave = a.subscribe(() => {});
    a.set(putItem(a.get(), { id: 'de-a', savedAt: 1 }, 10));
    leave();
    b.set(putItem(b.get(), { id: 'de-b', savedAt: 2 }, 10));
    // Without a component showing it (a button that only saves), and coming back to one that does.
    expect(ids(a)).toEqual(['de-b', 'de-a']);
    a.subscribe(() => {});
    a.set(putItem(a.get(), { id: 'de-a', savedAt: 3 }, 10));
    expect(ids(tab())).toEqual(['de-a', 'de-b']);
  });

  it('answers the same object while nothing changed', () => {
    const a = tab();
    a.set(putItem(a.get(), { id: 'x', savedAt: 1 }, 10));
    expect(a.get()).toBe(a.get());
    expect(tab().get()).toEqual(a.get());
  });

  it('works for the visit when the browser stores nothing', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('full');
      },
    });
    const a = tab();
    a.set(putItem(a.get(), { id: 'x', savedAt: 1 }, 10));
    expect(ids(a)).toEqual(['x']);
  });
});
