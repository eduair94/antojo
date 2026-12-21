import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Result } from '@/lib/data';
import { CatalogUnavailable, keepLastGood } from '@/lib/keep-last-good';

const good: Result<number> = { ok: true, value: 1 };
const bad: Result<number> = { ok: false, error: 'No pudimos leer los precios en este momento. Probá de nuevo en un rato.' };

describe('keepLastGood', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('lets a page render when every read worked', () => {
    expect(() => keepLastGood(good, good)).not.toThrow();
    expect(() => keepLastGood()).not.toThrow();
  });

  it('throws at run time when any read failed, so the cached render stays', () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-server');
    expect(() => keepLastGood(good, bad)).toThrow(CatalogUnavailable);
    expect(() => keepLastGood(bad)).toThrow('1 of 1 catalog reads failed');
  });

  it('throws with no phase set (next start does not always set one)', () => {
    vi.stubEnv('NEXT_PHASE', '');
    expect(() => keepLastGood(bad)).toThrow(CatalogUnavailable);
  });

  it('renders the inline message during next build instead of failing the deploy', () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build');
    expect(() => keepLastGood(bad, bad)).not.toThrow();
  });
});
