/* Cuatro Voces — funciona sin internet después de la primera visita */
const V = 'cuatro-voces-3';
const F = ['./', 'index.html', 'estilos.css', 'app.js', 'lector.js', 'partitura.js', 'audio.js', 'video.js', 'himnos.js', 'manifest.webmanifest', 'icono-192.png', 'icono-512.png', 'lib/glifos.js', 'lib/piano.js', 'lib/pdf.min.js', 'lib/pdf.worker.min.js', 'lib/video-lib.js', 'lib/h264.js', 'lib/alegreya-latin-400-normal.woff2', 'lib/alegreya-latin-700-normal.woff2', 'lib/alegreya-sans-latin-400-normal.woff2', 'lib/alegreya-sans-latin-500-normal.woff2', 'lib/alegreya-sans-latin-700-normal.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(F)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('cuatro-voces-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const fija = u.pathname.includes('/lib/') || u.pathname.endsWith('.png');
  const red = () => fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const k = r.clone(); caches.open(V).then(c => c.put(e.request, k)); } return r; });
  e.respondWith(fija ? caches.match(e.request).then(r => r || red()) : red().catch(() => caches.match(e.request, { ignoreSearch: true })));
});
