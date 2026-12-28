import * as Sentry from '@sentry/nextjs';
import { scrubBreadcrumb, scrubEvent } from '@/lib/sentry-scrub';
import { TRACKING, TRACKING_ENABLED } from '@/lib/site';

/** Server and edge errors (render failures, route handlers) go to Sentry in production. */
export function register(): void {
  if (!TRACKING_ENABLED) return;
  Sentry.init({
    dsn: TRACKING.sentryDsn,
    environment: 'production',
    // No user, cookies, headers or bodies; query strings without the delivery point.
    dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: { deny: ['lat', 'lng', 'oobCode'] } },
    tracesSampleRate: 0.01,
    beforeSend: scrubEvent,
    beforeBreadcrumb: scrubBreadcrumb,
  });
}

export const onRequestError = Sentry.captureRequestError;
