import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSavedStore } from '@/components/saved/saved-store';
import { parseItems, parsePending, putItem, type SavedItem } from '@/lib/saved-list';

type Row = SavedItem & { title?: string };
/** Reading cleans the text, as every list does. */
const toItem = (row: unknown): Row => {
  const { title, ...rest } = row as Row;
  return title === undefined ? rest : { ...rest, title: title.trim() };
};
const parse = (value: unknown) => {
  const raw = (value ?? {}) as { items?: unknown; pending?: unknown };
  return { items: parseItems(raw.items, toItem, 10), pending: parsePending(raw.pending) };
};
/** One per tab: the same browser storage, each with its own memory. */
const tab = () => createSavedStore({ key: 'lista', collection: 'x', parse });
const ids = (store: ReturnType<typeof tab>) => store.get().items.map(({ id }) => id);

describe('a saved list open in two tabs', () => {
  let disk: Map<string, string>;
  let heard: ((event: object) => void)[];
  beforeEach(() => {
    disk = new Map();
    vi.stubGlobal('localStorage', { getItem: (key: string) => disk.get(key) ?? null, setItem: (key: string, value: string) => void disk.set(key, value) });
    heard = [];
    vi.stubGlobal('window', { addEventListener: (_: string, listener: (event: object) => void) => void heard.push(listener), removeEventListener: () => {} });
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

  it('leaves what is being typed as it is when the other tab writes the same back, cleaned', () => {
    const editor = tab();
    editor.subscribe(() => {});
    editor.set(putItem(editor.get(), { id: 'x', savedAt: 5, title: 'Mis ' } as Row, 10));
    disk.set('lista', JSON.stringify({ items: [{ id: 'x', savedAt: 5, title: 'Mis' }], pending: [] }));
    heard[0]({ key: 'lista' });
    expect(editor.get()).toEqual({ items: [{ id: 'x', savedAt: 5, title: 'Mis ' }], pending: [] });
    // Typed on while the other tab was writing what it knew: that goes back to it.
    editor.set(putItem(editor.get(), { id: 'x', savedAt: 6, title: 'Mis pi' } as Row, 10));
    disk.set('lista', JSON.stringify({ items: [{ id: 'x', savedAt: 5, title: 'Mis' }], pending: [] }));
    heard[0]({ key: 'lista' });
    expect(JSON.parse(disk.get('lista')!)).toEqual({ items: [{ id: 'x', savedAt: 6, title: 'Mis pi' }], pending: ['x'] });
    // A real change of the other tab is taken, and so is its clearing the list (signing out).
    disk.set('lista', JSON.stringify({ items: [{ id: 'x', savedAt: 7, title: 'Otras' }], pending: ['x'] }));
    heard[0]({ key: 'lista' });
    expect(editor.get().items).toEqual([{ id: 'x', savedAt: 7, title: 'Otras' }]);
    disk.set('lista', JSON.stringify({ items: [], pending: [] }));
    heard[0]({ key: 'lista' });
    expect(editor.get()).toEqual({ items: [], pending: [] });
  });

  it('takes what the other tab read from the account, even with an older date, when nothing is owed here', () => {
    const idle = tab();
    idle.subscribe(() => {});
    idle.set({ items: [{ id: 'x', savedAt: 9, title: 'Vieja' }], pending: [] });
    // Edited on another device whose clock runs behind; the other tab brought it from the account.
    const fresh = JSON.stringify({ items: [{ id: 'x', savedAt: 8, title: 'Nueva' }], pending: [] });
    disk.set('lista', fresh);
    heard[0]({ key: 'lista' });
    expect(idle.get()).toEqual({ items: [{ id: 'x', savedAt: 8, title: 'Nueva' }], pending: [] });
    expect(disk.get('lista')).toBe(fresh);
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
