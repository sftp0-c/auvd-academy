// Service Worker Академии УВД: Web Push уведомления + офлайн-кэш шпаргалки и базы знаний.
const VERSION = 'auvd-v3';
const SHELL = ['/', '/manifest.webmanifest', '/icon.svg', '/maps/tagansky-law-map.png'];
const DATA_CACHE = `${VERSION}-data`;

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(VERSION).then(cache => Promise.allSettled(SHELL.map(u => cache.add(new Request(u, { cache: 'reload' }))))).catch(() => {})
  );
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => !k.startsWith(VERSION)).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

// Web Push: показываем уведомление
self.addEventListener('push', event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { title: 'Академия УВД', body: event.data ? event.data.text() : '' }; }
  const title = data.title || 'Академия УВД';
  const options = {
    body: data.body || '',
    icon: '/icon.svg',
    badge: '/icon.svg',
    tag: data.tag || 'auvd',
    renotify: true,
    data: { url: data.url || '/' },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of all) {
      try {
        const u = new URL(client.url);
        if (u.origin === self.location.origin) {
          await client.focus();
          client.postMessage({ type: 'auvd:navigate', url });
          return;
        }
      } catch {}
    }
    await self.clients.openWindow(url);
  })());
});

// Офлайн-кэш: данные шпаргалки и базы знаний (stale-while-revalidate), статика — cache-first
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // API шпаргалки и базы знаний — кэшируем для офлайна
  if (url.pathname.startsWith('/api/cheatsheet') || url.pathname.startsWith('/api/kb') || url.pathname.startsWith('/api/map')) {
    event.respondWith((async () => {
      const cache = await caches.open(DATA_CACHE);
      const cached = await cache.match(req);
      const network = fetch(req).then(res => {
        if (res && res.ok) cache.put(req, res.clone());
        return res;
      }).catch(() => null);
      if (cached) { event.waitUntil(network); return cached; }
      const res = await network;
      if (res) return res;
      return new Response(JSON.stringify({ error: 'Офлайн: нет сети, а данные ещё не загружались', offline: true }), {
        status: 503, headers: { 'Content-Type': 'application/json' },
      });
    })());
    return;
  }

  // Навигация — network-first, при отсутствии сети отдаём кэш
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        const cache = await caches.open(VERSION);
        if (fresh && fresh.ok) cache.put('/', fresh.clone()).catch(() => {});
        return fresh;
      } catch {
        const cached = await caches.match('/');
        return cached || new Response('<h1>Офлайн</h1><p>Нет соединения с сетью. Откройте сайт при подключении к интернету.</p>', { headers: { 'Content-Type': 'text/html; charset=utf-8' }, status: 503 });
      }
    })());
    return;
  }

  // Статика Next.js и изображения — cache-first
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/maps/') || url.pathname.startsWith('/uploads/') || /\.(?:png|jpg|jpeg|svg|webp|ico|woff2?)$/i.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(VERSION);
      const cached = await cache.match(req);
      if (cached) return cached;
      try {
        const res = await fetch(req);
        if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
        return res;
      } catch {
        return cached || new Response('', { status: 504 });
      }
    })());
  }
});
