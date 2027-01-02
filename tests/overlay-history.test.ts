import { beforeEach, describe, expect, it, vi } from 'vitest';

type Overlays = typeof import('@/lib/overlay-history');

/** A browser's history: going back takes a moment, and a new entry drops the ones after it. */
class FakeHistory extends EventTarget {
  entries: { state: unknown; url: string }[] = [{ state: null, url: '/' }];
  at = 0;
  history = {
    pushState: (state: unknown, _: string, url?: string) => {
      this.entries = [...this.entries.slice(0, this.at + 1), { state, url: url ?? this.url }];
      this.at += 1;
    },
    replaceState: (state: unknown, _: string, url?: string) => {
      this.entries[this.at] = { state, url: url ?? this.url };
    },
    back: () => this.go(-1),
  };
  constructor() {
    super();
    Object.defineProperty(this.history, 'state', { get: () => this.entries[this.at].state });
  }
  get url() {
    return this.entries[this.at].url;
  }
  go(by: number) {
    setTimeout(() => {
      if (!this.entries[this.at + by]) throw new Error('left the site');
      this.at += by;
      this.dispatchEvent(new Event('popstate'));
    }, 5);
  }
}

let page: FakeHistory;
let overlays: Overlays;

/** What `useOverlayBack` does for one overlay. */
function overlay() {
  let entry: ReturnType<Overlays['enterOverlay']> | null = null;
  const self = {
    shown: false,
    open() {
      entry = overlays.enterOverlay(entry);
      self.shown = true;
      page.addEventListener('popstate', onPopState);
    },
    close() {
      if (!entry || !self.shown) return;
      self.shown = false;
      page.removeEventListener('popstate', onPopState);
      overlays.leaveOverlay(entry);
    },
    adopt: () => entry && overlays.adoptOverlay(entry),
  };
  const onPopState = () => {
    if (entry && overlays.overlayDepth() < entry.level) self.close();
  };
  return self;
}

const settled = () => vi.runAllTimersAsync();
async function back() {
  page.history.back();
  await settled();
}
/** The router writes its own state, without ours. */
const routerReplaces = (url: string) => page.history.replaceState({ router: true }, '', url);

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  page = new FakeHistory();
  vi.stubGlobal('window', page);
  overlays = await import('@/lib/overlay-history');
  return () => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  };
});

describe('overlays and the Back button', () => {
  it('closes one thing at a time', async () => {
    const [full, card, panel] = [overlay(), overlay(), overlay()];
    full.open();
    card.open();
    panel.open();
    await back();
    expect([full.shown, card.shown, panel.shown]).toEqual([true, true, false]);
    await back();
    expect([full.shown, card.shown]).toEqual([true, false]);
    await back();
    expect(full.shown).toBe(false);
    expect(page.at).toBe(0);
  });

  it('takes its entry away when closed from inside, also two at once', async () => {
    const [gallery, photo] = [overlay(), overlay()];
    gallery.open();
    photo.open();
    photo.close();
    gallery.close();
    await settled();
    expect(page.at).toBe(0);
  });

  it('keeps its entry when it opens again at once (StrictMode)', async () => {
    const view = overlay();
    view.open();
    view.close();
    view.open();
    await settled();
    expect([view.shown, page.at]).toEqual([true, 1]);
  });

  it('leaves the filters open when a filter closes the card under them, and Back never does nothing', async () => {
    const [full, card, panel] = [overlay(), overlay(), overlay()];
    full.open();
    card.open();
    panel.open();
    card.close();
    await settled();
    expect([full.shown, panel.shown]).toEqual([true, true]);
    await back();
    expect([full.shown, panel.shown, overlays.overlayDepth()]).toEqual([true, false, 1]);
    await back();
    expect([full.shown, page.at]).toEqual([false, 0]);
  });
});

describe('an overlay over a page that changes its URL', () => {
  /** The full-screen map of the search, and a filter applied from its sheet: still loading. */
  async function applying() {
    const [full, sheet] = [overlay(), overlay()];
    full.open();
    sheet.open();
    overlays.releaseOverlay();
    sheet.close();
    full.adopt();
    await settled();
    return full;
  }

  it('undoes the filter first, then closes', async () => {
    const full = await applying();
    routerReplaces('/?max=300');
    full.adopt();
    await back();
    expect([full.shown, page.url]).toEqual([true, '/']);
    await back();
    expect([full.shown, page.at]).toEqual([false, 0]);
  });

  it('keeps the filter when a pin was tapped before the answer arrived', async () => {
    const full = await applying();
    const card = overlay();
    card.open();
    routerReplaces('/?max=300');
    full.adopt();
    card.close();
    await settled();
    expect([full.shown, page.url]).toEqual([true, '/?max=300']);
  });

  it('closes only the card after the same search again', async () => {
    const [full, card] = [overlay(), overlay()];
    full.open();
    routerReplaces('/');
    full.adopt();
    card.open();
    await back();
    expect([full.shown, card.shown]).toEqual([true, false]);
  });

  it('leaves no dead entry after undoing a filter and closing from inside', async () => {
    const full = await applying();
    routerReplaces('/?max=300');
    full.adopt();
    await back();
    full.close();
    await settled();
    expect(page.at).toBe(0);
  });

  it('closes on the filtered page without going back', async () => {
    const full = await applying();
    routerReplaces('/?max=300');
    full.adopt();
    full.close();
    await settled();
    expect([page.url, overlays.overlayOpen()]).toEqual(['/?max=300', false]);
    await back();
    expect([page.url, page.at]).toEqual(['/', 0]);
  });
});
