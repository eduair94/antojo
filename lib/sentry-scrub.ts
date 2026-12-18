import type { Breadcrumb, ErrorEvent } from '@sentry/nextjs';
import { withoutCoordinates } from './tracking-url';

/** Error reports keep the page but never the visitor's coordinates. */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  if (event.request?.url) event.request.url = withoutCoordinates(event.request.url);
  if (typeof event.request?.query_string === 'string') {
    event.request.query_string = withoutCoordinates(`/?${event.request.query_string}`).replace(/^\/\??/, '');
  }
  if (event.transaction) event.transaction = withoutCoordinates(event.transaction);
  return event;
}

/** Navigation and fetch breadcrumbs carry URLs: drop the coordinates from them too. */
export function scrubBreadcrumb(crumb: Breadcrumb): Breadcrumb {
  const data = crumb.data;
  if (data) {
    for (const key of ['from', 'to', 'url']) {
      if (typeof data[key] === 'string') data[key] = withoutCoordinates(data[key]);
    }
  }
  return crumb;
}
