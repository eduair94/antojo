import { describe, expect, it } from 'vitest';
import { DEFAULT_VIEW, VIEW_BOOT_SCRIPT, VIEW_STORAGE_KEY, parseViewMode } from '@/lib/view-mode';

/** Runs the boot script against a fake document and storage; returns the `data-view` it left. */
function boot(stored: string | null, { throws = false } = {}): string | undefined {
  const dataset: Record<string, string> = {};
  const localStorage = {
    getItem: (key: string) => {
      if (throws) throw new Error('SecurityError');
      return key === VIEW_STORAGE_KEY ? stored : null;
    },
  };
  new Function('localStorage', 'document', VIEW_BOOT_SCRIPT)(localStorage, { documentElement: { dataset } });
  return dataset.view;
}

describe('parseViewMode', () => {
  it('reads both views', () => {
    expect(parseViewMode('tarjetas')).toBe('tarjetas');
    expect(parseViewMode('lista')).toBe('lista');
  });

  it('falls back to cards for anything else', () => {
    expect(DEFAULT_VIEW).toBe('tarjetas');
    for (const value of [null, undefined, '', 'grid', 'LISTA']) expect(parseViewMode(value)).toBe('tarjetas');
  });
});

describe('VIEW_BOOT_SCRIPT', () => {
  it('marks the page as a list when the visitor chose the list', () => {
    expect(boot('lista')).toBe('lista');
  });

  it('leaves the page as cards otherwise', () => {
    expect(boot(null)).toBeUndefined();
    expect(boot('tarjetas')).toBeUndefined();
    expect(boot('<script>')).toBeUndefined();
  });

  it('survives a browser that refuses storage', () => {
    expect(boot('lista', { throws: true })).toBeUndefined();
  });
});
