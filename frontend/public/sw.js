// Service worker: shows Web Push notifications and opens their page when tapped.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data && event.data.text() };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Casino Transmediale', {
      body: data.body || '',
      tag: data.tag,
      icon: '/logo192.png',
      data: { url: data.url || '/notifications' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const win of windows) {
      try {
        await win.focus();
        await win.navigate(url);
        return;
      } catch {
        // Not controlled by this worker yet; open a new window instead.
      }
    }
    await self.clients.openWindow(url);
  })());
});
