/**
 * Requests per visitor for the map's API routes: a fixed window per key, in
 * memory (the site runs as one process on box13). Pure apart from the clock,
 * tested in tests/rate-limit.test.ts.
 */
export interface RateLimiter {
  /** True when `key` may make one more request in this window. */
  take(key: string): boolean;
  /** Whether `key` has none left in this window, without spending one. */
  spent(key: string): boolean;
  size(): number;
}

export function createRateLimiter({ limit, windowMs, now = Date.now, maxKeys = 10_000 }: { limit: number; windowMs: number; now?: () => number; maxKeys?: number }): RateLimiter {
  const windows = new Map<string, { start: number; count: number }>();
  const sweep = (at: number) => {
    for (const [key, window] of windows) if (at - window.start >= windowMs) windows.delete(key);
    // Still full of live windows (a flood of new keys): drop the oldest.
    while (windows.size >= maxKeys) windows.delete(windows.keys().next().value!);
  };
  return {
    take(key) {
      const at = now();
      const window = windows.get(key);
      if (!window || at - window.start >= windowMs) {
        if (!window && windows.size >= maxKeys) sweep(at);
        windows.set(key, { start: at, count: 1 });
        return true;
      }
      if (window.count >= limit) return false;
      window.count++;
      return true;
    },
    spent(key) {
      const window = windows.get(key);
      return Boolean(window && now() - window.start < windowMs && window.count >= limit);
    },
    size: () => windows.size,
  };
}

/** The visitor's address behind Cloudflare (the tunnel sets cf-connecting-ip), else the first forwarded one. */
export function clientIp(headers: Headers): string {
  return headers.get('cf-connecting-ip')?.trim() || headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

/** Who an address counts as: one home or phone holds a whole IPv6 /64, and could ask from a new address each time. */
export function clientNetwork(ip: string): string {
  if (!ip.includes(':') || ip.includes('.')) return ip;
  const [head, tail] = ip.split('::').map((part) => (part ? part.split(':') : []));
  const groups = tail ? [...head, ...Array<string>(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail] : head;
  return groups
    .slice(0, 4)
    .map((group) => parseInt(group, 16).toString(16))
    .join(':');
}
