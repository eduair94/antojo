import * as Sentry from '@sentry/nextjs';
import { scrubBreadcrumb, scrubEvent } from '@/lib/sentry-scrub';
import { TRACKING, TRACKING_ENABLED } from '@/lib/site';

// Browser errors and a small sample of page loads (the org shares one span budget). Production only.
if (TRACKING_ENABLED) {
  Sentry.init({
    dsn: TRACKING.sentryDsn,
    environment: 'production',
    // No user, cookies, headers or bodies; query strings without the delivery address or a sign-in code.
    dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: { deny: ['lat', 'lng', 'direccion', 'oobCode'] } },
    tracesSampleRate: 0.02,
    beforeSend: scrubEvent,
    beforeBreadcrumb: scrubBreadcrumb,
    ignoreErrors: [
      // Browser extensions and in-app browsers, not the site.
      'ResizeObserver loop limit exceeded',
      'ResizeObserver loop completed with undelivered notifications',
      /^Non-Error promise rejection captured/,
    ],
  });
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
