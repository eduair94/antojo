/*
 * Notices of what the visitor follows (components/follow/push.ts registers it when they turn them on).
 * It only shows them and opens their page: it keeps no copy of the site and touches no request.
 */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data.json();
  } catch {
    // Browsers demand a notice for every push: the plain one below.
  }
  event.waitUntil(
    self.registration.showNotification(message.title || 'Antojo', {
      body: message.body || 'Hay novedades de lo que seguís.',
      icon: '/icon.png',
      lang: 'es-UY',
      // One notice at a time: today's takes the place of yesterday's.
      tag: 'avisos',
      data: { url: message.url || '/avisos' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data.url, self.location.origin);
  // Only pages of this site.
  event.waitUntil(self.clients.openWindow(url.origin === self.location.origin ? url.href : '/avisos'));
});
