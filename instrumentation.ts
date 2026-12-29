import * as Sentry from '@sentry/nextjs';
import { scrubBreadcrumb, scrubEvent } from '@/lib/sentry-scrub';
import { TRACKING, TRACKING_ENABLED } from '@/lib/site';

/** Server and edge errors (render failures, route handlers) go to Sentry in production; the server also starts the clocks of the notices (lib/follow/clock.ts) and of the watchdog (lib/admin/clock.ts). */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startFollowClock } = await import('@/lib/follow/clock');
    startFollowClock();
    const { startAdminClock } = await import('@/lib/admin/clock');
    startAdminClock();
  }
  if (!TRACKING_ENABLED) return;
  Sentry.init({
    dsn: TRACKING.sentryDsn,
    environment: 'production',
    // `q`, `lon`: how the street and the point go to the address services (lib/geocode.ts); names match by part, so `lon` is `longitud` too.
    // No user, cookies, headers or bodies; query strings without the delivery address or what signs somebody in or unsubscribes them.
    dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: { deny: ['q', 'lat', 'lng', 'lon', 'direccion', 'oobCode', 'firma'] } },
    tracesSampleRate: 0.01,
    beforeSend: scrubEvent,
    beforeBreadcrumb: scrubBreadcrumb,
  });
}

export const onRequestError = Sentry.captureRequestError;
