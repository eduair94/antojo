import { describe, expect, it } from 'vitest';
import { AUTO_RETRY_WINDOW_MS, claimAutoRetry } from '@/lib/error-retry';

function memory(): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
  } as Storage;
}

describe('claimAutoRetry', () => {
  it('retries a page once, then leaves it to the button', () => {
    const storage = memory();
    expect(claimAutoRetry(storage, '/plato/rolls-de-sushi/palermo', 1_000)).toBe(true);
    expect(claimAutoRetry(storage, '/plato/rolls-de-sushi/palermo', 5_000)).toBe(false);
  });

  it('counts each page on its own', () => {
    const storage = memory();
    expect(claimAutoRetry(storage, '/ciudad/montevideo', 1_000)).toBe(true);
    expect(claimAutoRetry(storage, '/barrio/pocitos', 1_000)).toBe(true);
  });

  it('retries again once the window has passed', () => {
    const storage = memory();
    claimAutoRetry(storage, '/', 1_000);
    expect(claimAutoRetry(storage, '/', 1_000 + AUTO_RETRY_WINDOW_MS - 1)).toBe(false);
    expect(claimAutoRetry(storage, '/', 1_000 + AUTO_RETRY_WINDOW_MS)).toBe(true);
  });

  it('never retries without working storage (no guard against a loop)', () => {
    expect(claimAutoRetry(null, '/', 1_000)).toBe(false);
    const broken = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => undefined,
    };
    expect(claimAutoRetry(broken, '/', 1_000)).toBe(false);
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    expect(claimAutoRetry(full, '/', 1_000)).toBe(false);
  });

  it('ignores a garbled note', () => {
    const storage = memory();
    storage.setItem('antojo:reintento:/', 'not a number');
    expect(claimAutoRetry(storage, '/', 1_000)).toBe(true);
  });
});
