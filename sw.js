// Service Worker mínimo para que LabStock sea instalable como PWA.
// Estrategia: cache-first para los assets locales (HTML, JS, manifest, iconos),
// y network-first para todo lo demás (CDNs, fuentes).

const CACHE_NAME = 'labstock-v1';
const LOCAL_ASSETS = [
  './',
  './index.html',
  './app.js',
  './icon-wrapper.js',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
];

// Instalación: precarga los assets locales
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(LOCAL_ASSETS).catch(() => {
        // Si algún asset falla (ej. iconos opcionales), continuamos igual
      }))
      .then(() => self.skipWaiting())
  );
});

// Activación: limpiar caches antiguos
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Fetch: cache-first para mismo origen, network-first para externos
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  const sameOrigin = url.origin === self.location.origin;

  if (event.request.method !== 'GET') return;

  if (sameOrigin) {
    // Cache-first para assets locales
    event.respondWith(
      caches.match(event.request).then((cached) => {
        return cached || fetch(event.request).then((response) => {
          // Solo cachear respuestas exitosas
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        }).catch(() => cached); // si falla la red y hay cache, devolverlo
      })
    );
  } else {
    // Network-first para CDNs externos (React, Lucide, fuentes)
    event.respondWith(
      fetch(event.request).then((response) => {
        if (response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      }).catch(() => caches.match(event.request))
    );
  }
});
