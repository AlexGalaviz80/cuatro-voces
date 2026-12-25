/* Cuatro Voces — funciona sin internet después de la primera visita */
const V = 'cuatro-voces-8';
const F = ['./', 'app.js', 'estilos.css', 'h264.js', 'himnos.js', 'icono-192.png', 'icono-512.png', 'index.html', 'manifest.webmanifest', 'pdf.min.js', 'pdf.worker.min.js', 'piano.js', 'video-lib.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => Promise.allSettled(F.map(f => c.add(new Request(f, { cache: 'reload' }))))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('cuatro-voces-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const fija = /\/(pdf\.min|pdf\.worker\.min|piano|video-lib|h264|tesseract\.min|worker\.min|tesseract-core-simd-lstm\.wasm)\.js$|\.gz$|\.png$/.test(u.pathname);
  const red = () => fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const k = r.clone(); caches.open(V).then(c => c.put(e.request, k)); } return r; });
  e.respondWith(fija ? caches.match(e.request).then(r => r || red()) : red().catch(() => caches.match(e.request, { ignoreSearch: true })));
});
