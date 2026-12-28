import { describe, expect, it } from 'vitest';
import { clientIp, clientNetwork, createRateLimiter } from '@/lib/rate-limit';

describe('createRateLimiter', () => {
  it('lets `limit` requests through per key and window, then refuses', () => {
    let now = 0;
    const limiter = createRateLimiter({ limit: 2, windowMs: 60_000, now: () => now });
    expect(limiter.take('a')).toBe(true);
    expect(limiter.take('a')).toBe(true);
    expect(limiter.take('a')).toBe(false);
    expect(limiter.take('b')).toBe(true);
    now = 60_000;
    expect(limiter.take('a')).toBe(true);
  });

  it('says whether a key has none left, without spending one', () => {
    let now = 0;
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: () => now });
    expect(limiter.spent('a')).toBe(false);
    limiter.take('a');
    expect(limiter.spent('a')).toBe(true);
    now = 1000;
    expect(limiter.spent('a')).toBe(false);
  });

  it('forgets old windows so the table does not grow without end', () => {
    let now = 0;
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: () => now, maxKeys: 3 });
    for (const key of ['a', 'b', 'c', 'd']) limiter.take(key);
    now = 5000;
    limiter.take('e');
    expect(limiter.size()).toBeLessThanOrEqual(3);
  });
});

describe('clientNetwork', () => {
  it('is the /64 of an IPv6 address, and an IPv4 one as it is', () => {
    expect(clientNetwork('2800:a4:12:3400:1:2:3:4')).toBe('2800:a4:12:3400');
    expect(clientNetwork('2800:00a4:12:3400::9')).toBe('2800:a4:12:3400');
    expect(clientNetwork('2800:a4::1')).toBe('2800:a4:0:0');
    expect(clientNetwork('200.40.1.2')).toBe('200.40.1.2');
    expect(clientNetwork('::ffff:200.40.1.2')).toBe('::ffff:200.40.1.2');
    expect(clientNetwork('unknown')).toBe('unknown');
  });
});

describe('clientIp', () => {
  it("prefers Cloudflare's header, then the first forwarded address", () => {
    expect(clientIp(new Headers({ 'cf-connecting-ip': '1.2.3.4', 'x-forwarded-for': '5.6.7.8' }))).toBe('1.2.3.4');
    expect(clientIp(new Headers({ 'x-forwarded-for': '5.6.7.8, 10.0.0.1' }))).toBe('5.6.7.8');
    expect(clientIp(new Headers())).toBe('unknown');
  });
});
