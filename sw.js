'use strict';
const NOME = 'assistente-0.6.0';
const FILE = ['./', 'index.html', 'stile.css', 'audio.js', 'figura.js', 'app.js', 'microfono.js', 'manifest.webmanifest', 'icona-192.png', 'icona-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(NOME).then(c => c.addAll(FILE.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
// Stesso indirizzo delle altre app: si cancellano SOLO le cache dell'Assistente
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(n => Promise.all(n.filter(x => x.startsWith('assistente-') && x !== NOME).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin || e.request.url.includes('.apk')) return; // l'app Android e' grossa: non si tiene
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(NOME).then(k => k.put(e.request, c))); } return r; }).catch(() => caches.open(NOME).then(k => k.match(e.request, { ignoreSearch: true }))));
});
