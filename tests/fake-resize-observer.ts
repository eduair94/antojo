import { vi } from 'vitest';

/** Replaces ResizeObserver: `resize()` tells every element being watched, `watching()` counts them. */
export function fakeResizeObserver() {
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
