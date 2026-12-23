const CACHE = 'egypt-wallet-v3';
const BASE = self.registration.scope;
const INDEX = new URL('./index.html', BASE).href;
const FILES = ['', 'index.html', 'styles.css', 'plan.css', 'config.js', 'app.js', 'plan.js', 'plan-logic.js'].map((file) => new URL(file, BASE).href);

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith('egypt-wallet-') && key !== CACHE).map((key) => caches.delete(key)))));
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || !new URL(request.url).pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then((response) => {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put(INDEX, copy));
      return response;
    }).catch(() => caches.match(INDEX)));
    return;
  }
  event.respondWith(caches.match(request).then((cached) => cached || fetch(request)));
});
