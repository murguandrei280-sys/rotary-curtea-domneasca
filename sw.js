const CACHE = 'rotary-v7';
const FILES = ['./', './index.html', './css/style.css?v=6', './js/app.js?v=6', './js/supabase.js?v=6', './manifest.json'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request))
  );
});

self.addEventListener('push', e => {
  const { title, body, eventId } = e.data ? e.data.json() : {};
  e.waitUntil(self.registration.showNotification(title || 'Rotary Iași Curtea Domnească', {
    body, icon: './icons/icon-192.png', badge: './icons/icon-192.png', vibrate: [200, 100, 200], data: { eventId }
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const id = e.notification.data?.eventId, url = id ? `./?event=${encodeURIComponent(id)}` : './';
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const c = list[0];
    return c ? c.navigate(url).then(w => w && w.focus()) : clients.openWindow(url);
  }));
});
