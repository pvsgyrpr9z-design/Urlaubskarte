/* Service Worker = kleiner Helfer, den der Browser im Hintergrund für diese Seite laufen lässt.
   Er sitzt zwischen App und Internet und legt Kopien ab, damit die App auch ohne Netz startet.

   Strategie:
   - App selbst (index.html, Icons …): erst Internet versuchen, sonst gespeicherte Kopie.
     So kommen Updates von GitHub sofort an, und offline startet trotzdem alles.
   - Bibliotheken (Leaflet, Firebase, QR-Code): einmal laden, dann aus dem Speicher.
   - Firebase-Datenverkehr selbst lässt er in Ruhe, den Offline-Speicher dafür macht Firebase selbst.
   - Kartenkacheln: was man schon angesehen hat, bleibt offline sichtbar (max. ~1500 Kacheln).
   Bei größeren Änderungen an dieser Datei die Versionsnummer erhöhen. */
const V = 'v4';
const APP = 'app-' + V, LIB = 'lib-' + V, TILES = 'tiles-' + V, MAX_TILES = 1500;
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'apple-touch-icon.png', 'qrcode.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(k => ![APP, LIB, TILES].includes(k)).map(k => caches.delete(k))
  )).then(() => self.clients.claim()));
});

async function networkFirst(req) {
  const c = await caches.open(APP);
  try { const r = await fetch(req); if (r.ok) c.put(req, r.clone()); return r; }
  catch (e) { return (await c.match(req, { ignoreSearch: true })) || (await c.match('index.html')) || Response.error(); }
}
async function cacheFirst(req, name, max) {
  const c = await caches.open(name);
  const hit = await c.match(req); if (hit) return hit;
  const r = await fetch(req);
  if (r.ok || r.type === 'opaque') {
    await c.put(req, r.clone());
    if (max) c.keys().then(k => { if (k.length > max) k.slice(0, k.length - max).forEach(x => c.delete(x)); });
  }
  return r;
}

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin === location.origin) return e.respondWith(networkFirst(req));
  if (u.hostname === 'tile.openstreetmap.org') return e.respondWith(cacheFirst(req, TILES, MAX_TILES));
  if (u.hostname === 'cdnjs.cloudflare.com' || (u.hostname === 'www.gstatic.com' && u.pathname.startsWith('/firebasejs/')))
    return e.respondWith(cacheFirst(req, LIB));
  // alles andere (Ortssuche, Firebase-Datenverkehr) geht direkt ins Internet
});
