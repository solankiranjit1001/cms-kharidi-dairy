// v13.1: app files open from the phone's cache at once (stale-while-revalidate); a fresh copy is fetched
// in the background, so an update shows on the next opening. API calls (/api/*) are never cached —
// financial data always comes live from the server.
const CACHE = 'cms-kharidi-v13.1.1';
const SHELL = ['/', '/index.html', '/style.css', '/manifest.webmanifest', '/icon.svg', '/fonts/noto-gujarati.woff2', '/fonts/noto-latin.woff2',
  '/js/main.js', '/js/api.js', '/js/ui.js', '/js/state.js', '/js/forms.js', '/js/pages.js', '/js/reports.js', '/js/settings.js', '/js/market-ref.js', '/js/credit.js', '/js/messages.js', '/js/homebook.js', '/js/analysis.js', '/js/splash.js', '/js/boot.js', '/js/suggest.js', '/js/mobile.js', '/mataji.jpg'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  const key = url.pathname === '/' ? '/index.html' : url.pathname; // ignore ?query and the page hash
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const cached = await c.match(key);
    const fresh = fetch(e.request).then((res) => {
      if (res.ok && res.type === 'basic') c.put(key, res.clone());
      return res;
    });
    if (cached) { e.waitUntil(fresh.catch(() => {})); return cached; }
    return fresh.catch(() => c.match('/index.html'));
  }));
});
