/**
 * The browser history of the overlays (quick view, filters, gallery, the
 * full-screen map): Back closes the one on top. Used through `useOverlayBack`.
 *
 * Each open overlay has a history entry of its own, which says how many are
 * open there and whose it is. An entry whose overlay is no longer open is
 * skipped as soon as it is the current one. So an overlay can close under
 * another (a filter leaves out the place whose card is open): the one on top
 * keeps its entry, and the other's goes away when it is reached.
 */

const MARK = 'antojoOverlay';
const OWNER = 'antojoOverlayOwner';
/** The page's own entry, marked for an overlay that was open when it changed its URL: nobody added it, so it stays. */
const KEPT = 'antojoOverlayKept';

export interface OverlayEntry {
  id: string;
  level: number;
}

const open = new Set<string>();
let opened = 0;
let listening = false;
/** The closed overlay whose entry is being taken back: going back takes a moment, and asking twice would leave the page. */
let leaving: string | null = null;

const state = (): Record<string, unknown> => window.history.state ?? {};

/** How many overlays the current history entry has open. */
export const overlayDepth = () => Number(state()[MARK] ?? 0);

/** Whether some overlay is open over the page. */
export const overlayOpen = () => overlayDepth() > 0;

/**
 * Before a navigation that replaces the open overlay's own entry (the filters
 * applied from their sheet): the entry stops being the overlay's, so closing it
 * does not go back, which would cancel the navigation.
 */
export function releaseOverlay(): void {
  window.history.replaceState({ ...state(), [MARK]: 0, [OWNER]: undefined, [KEPT]: undefined }, '');
}

/** Leaves the current entry when its overlay is closed. */
function settle(): void {
  const { [OWNER]: owner, [KEPT]: kept } = state();
  if (typeof owner !== 'string' || open.has(owner) || owner === leaving) return;
  if (kept) return releaseOverlay();
  leaving = owner;
  window.history.back();
}

function listen(): void {
  if (listening) return;
  listening = true;
  window.addEventListener('popstate', () => {
    leaving = null;
    settle();
  });
}

/**
 * An overlay opens: one more entry, with the same URL and the router's own
 * state, so Next.js sees the same page on both. `before` is the entry the same
 * overlay had: opened again at once (React's StrictMode, or closing and
 * reopening in one go), it keeps it.
 */
export function enterOverlay(before: OverlayEntry | null): OverlayEntry {
  listen();
  if (before && before.id !== leaving && state()[OWNER] === before.id) {
    open.add(before.id);
    return before;
  }
  const entry = { id: `${Date.now().toString(36)}-${++opened}`, level: overlayDepth() + 1 };
  open.add(entry.id);
  window.history.pushState({ ...state(), [MARK]: entry.level, [OWNER]: entry.id, [KEPT]: undefined }, '');
  return entry;
}

/** An overlay closes, by Back or from inside: a tick later, so that it can open again at once, its entry goes away. */
export function leaveOverlay({ id }: OverlayEntry): void {
  open.delete(id);
  setTimeout(settle, 0);
}

/** The page changed its URL under an open overlay, and the new entry says nothing of it: now it does. */
export function adoptOverlay({ id, level }: OverlayEntry): void {
  if (overlayDepth() >= level) return;
  window.history.replaceState({ ...state(), [MARK]: level, [OWNER]: id, [KEPT]: true }, '');
}
