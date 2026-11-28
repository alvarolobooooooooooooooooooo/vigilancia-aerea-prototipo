// Service worker: la app abre sin red (núcleo en caché) y recibe avisos con la app cerrada.
// Nada de la API (/api/) se guarda aquí: los datos van cifrados en la bóveda, nunca en la caché.
const CACHE = 'va-v2';
const NUCLEO = ['./', './index.html', './manifest.webmanifest', './estilos/tokens.css', './estilos/app.css',
  './js/app.js', './js/ui.js', './js/estado.js', './js/formato.js', './js/iconos.js', './js/tokens.js',
  './js/datos/demo.js', './js/datos/demo-datos.js', './iconos/icono-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(NUCLEO)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return; // red directa
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match('./index.html')));
    return;
  }
  // Lo estático: de la caché al instante y se actualiza por detrás.
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const guardada = await c.match(e.request);
    const red = fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => guardada);
    return guardada || red;
  }));
});

// Aviso push SIN datos: solo «Nueva alerta». El detalle se ve dentro de la app, ya autenticada.
self.addEventListener('push', (e) => {
  e.waitUntil(self.registration.showNotification('Nueva alerta', {
    body: '', tag: 'va-alerta', renotify: true, requireInteraction: true,
    vibrate: [80, 60, 80, 60, 240], icon: 'iconos/icono-192.png',
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    const c = cs.find((x) => new URL(x.url).pathname.startsWith(new URL(self.registration.scope).pathname));
    return c ? c.focus() : self.clients.openWindow('./');
  }));
});
