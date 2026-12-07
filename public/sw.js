const CACHE_NAME = 'syclox-public-shell-v2';
const PUBLIC_ASSETS = ['/manifest.webmanifest', '/favicon.ico', '/icon-32.png', '/icon-192.png', '/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PUBLIC_ASSETS)),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))),
    ),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Excluir estrictamente API, páginas privadas y descargas de archivos de la caché compartida
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/modulos') ||
    url.pathname.startsWith('/inicio') ||
    url.pathname.startsWith('/catalogo') ||
    url.pathname.startsWith('/comercial') ||
    url.pathname.startsWith('/produccion') ||
    url.pathname.startsWith('/calidad') ||
    url.pathname.startsWith('/materiales') ||
    url.pathname.startsWith('/posventa') ||
    url.pathname.startsWith('/administracion') ||
    url.pathname.startsWith('/portal')
  ) {
    event.respondWith(fetch(request, { cache: 'no-store' }));
    return;
  }

  if (PUBLIC_ASSETS.includes(url.pathname) || url.pathname.startsWith('/media/')) {
    event.respondWith(
      caches.match(request).then((cached) => cached || fetch(request)),
    );
  }
});
