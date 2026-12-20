/**
 * Fixed-window counters kept in memory, for limits that only need to hold on
 * one process (the site runs as one Node process on box13). Keys are whatever
 * the caller limits by; nothing is written anywhere, and expired windows are
 * dropped as the map grows so a flood of keys cannot fill the memory.
 */
export class RateWindow {
  private readonly windows = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly max: number,
    private readonly windowMs: number,
    private readonly maxKeys = 10_000,
  ) {
    if (!Number.isInteger(max) || max < 1) throw new RangeError(`max must be a positive integer, got ${max}`);
  }

  /** Counts one hit for `key`; false once the window already holds `max` of them. */
  take(key: string, now = Date.now()): boolean {
    const current = this.windows.get(key);
    if (!current || current.resetAt <= now) {
      if (this.windows.size >= this.maxKeys) this.prune(now);
      this.windows.set(key, { count: 1, resetAt: now + this.windowMs });
      return true;
    }
    if (current.count >= this.max) return false;
    current.count++;
    return true;
  }

  /** Seconds until `key` may hit again (at least 1). */
  retryAfter(key: string, now = Date.now()): number {
    const current = this.windows.get(key);
    return current ? Math.max(1, Math.ceil((current.resetAt - now) / 1000)) : 1;
  }

  private prune(now: number) {
    for (const [key, window] of this.windows) if (window.resetAt <= now) this.windows.delete(key);
    // Still full of live windows: forget the oldest rather than grow without bound.
    while (this.windows.size >= this.maxKeys) {
      const oldest = this.windows.keys().next().value;
      if (oldest === undefined) break;
      this.windows.delete(oldest);
    }
  }
}
