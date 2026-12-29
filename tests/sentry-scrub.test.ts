import { describe, expect, it } from 'vitest';
import type { ErrorEvent } from '@sentry/nextjs';
import { scrubBreadcrumb, scrubEvent } from '@/lib/sentry-scrub';

describe('scrubEvent', () => {
  it('drops coordinates from the request URL, query string and transaction', () => {
    const event = {
      type: undefined,
      request: { url: 'https://antojo.cambio-uruguay.com/buscar?q=pizza&lat=-34.9&lng=-56.1', query_string: 'q=pizza&lat=-34.9&lng=-56.1' },
      transaction: '/buscar?lat=-34.9&lng=-56.1',
    } as ErrorEvent;
    const out = scrubEvent(event);
    expect(out.request?.url).toBe('https://antojo.cambio-uruguay.com/buscar?q=pizza');
    expect(out.request?.query_string).toBe('q=pizza');
    expect(out.transaction).toBe('/buscar');
  });
});

describe('scrubBreadcrumb', () => {
  it('drops coordinates from navigation and fetch URLs', () => {
    const crumb = scrubBreadcrumb({ category: 'navigation', data: { from: '/', to: '/buscar?lat=1&lng=2&q=sushi', url: '/api/x?lat=1' } });
    expect(crumb.data).toEqual({ from: '/', to: '/buscar?q=sushi', url: '/api/x' });
  });

  it('drops the street typed in the address search', () => {
    expect(scrubBreadcrumb({ category: 'fetch', data: { url: '/api/direcciones?direccion=Rivera+2010' } }).data).toEqual({ url: '/api/direcciones' });
    const asked = 'https://nominatim.openstreetmap.org/search?format=jsonv2&q=Rivera+2010';
    expect(scrubBreadcrumb({ category: 'http', data: { url: asked } }).data).toEqual({ url: 'https://nominatim.openstreetmap.org/search' });
  });
});
