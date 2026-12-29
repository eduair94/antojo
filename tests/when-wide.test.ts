import { afterEach, describe, expect, it, vi } from 'vitest';
import { whenWide } from '@/lib/when-wide';

const box = (offsetWidth: number) => ({ offsetWidth }) as unknown as HTMLElement & { offsetWidth: number };

function fakeObserver() {
  const live = new Set<() => void>();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private readonly callback: () => void) {}
      observe() {
        live.add(this.callback);
      }
      disconnect() {
        live.delete(this.callback);
      }
    },
  );
  return { resize: () => [...live].forEach((callback) => callback()), watching: () => live.size };
}

afterEach(() => vi.unstubAllGlobals());

describe('whenWide', () => {
  it('runs at once in a box that has a width', () => {
    const observer = fakeObserver();
    const onWide = vi.fn();
    whenWide(box(320), onWide);
    expect(onWide).toHaveBeenCalledTimes(1);
    expect(observer.watching()).toBe(0);
  });

  it('waits in a box with no width, then runs a single time', () => {
    const observer = fakeObserver();
    const onWide = vi.fn();
    const element = box(0);
    whenWide(element, onWide);
    observer.resize();
    expect(onWide).not.toHaveBeenCalled();
    Object.assign(element, { offsetWidth: 320 });
    observer.resize();
    observer.resize();
    expect(onWide).toHaveBeenCalledTimes(1);
    expect(observer.watching()).toBe(0);
  });

  it('stops waiting when the unit leaves the page', () => {
    const observer = fakeObserver();
    const onWide = vi.fn();
    const element = box(0);
    whenWide(element, onWide)();
    Object.assign(element, { offsetWidth: 320 });
    observer.resize();
    expect(onWide).not.toHaveBeenCalled();
  });
});
