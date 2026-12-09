// casa service worker: serves every piece under ./p/ by fetching its .enc twin and decrypting it with the key the page
// stored in IndexedDB after the password. Without the key a page goes to the door (./?ir=…). Same format as src/cripto.js.
const BASE = new URL('./', self.registration.scope).pathname;
const TIPOS = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8', txt: 'text/plain; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', avif: 'image/avif', gif: 'image/gif', ico: 'image/x-icon', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', mp4: 'video/mp4', webm: 'video/webm', mp3: 'audio/mpeg', wav: 'audio/wav', pdf: 'application/pdf', wasm: 'application/wasm', glb: 'model/gltf-binary' };
const db = () => new Promise((ok, mal) => { const r = indexedDB.open('casa', 1); r.onupgradeneeded = () => r.result.createObjectStore('k'); r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });
async function leerLlave() {
  try { const d = await db(); return await new Promise((ok) => { const q = d.transaction('k').objectStore('k').get('llave'); q.onsuccess = () => ok(q.result || null); q.onerror = () => ok(null); }); } catch { return null; }
}
const puerta = (u) => Response.redirect(`${BASE}?ir=${encodeURIComponent(u.pathname + u.search)}`, 302);

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin || !u.pathname.startsWith(`${BASE}p/`)) return;
  e.respondWith(servir(e.request, u));
});

async function servir(req, u) {
  let ruta = u.pathname;
  const ultimo = ruta.split('/').pop();
  if (ruta.endsWith('/')) ruta += 'index.html';
  else if (!/\.[a-z0-9]+$/i.test(ultimo)) return Response.redirect(`${u.pathname}/${u.search}`, 301);
  const llave = await leerLlave();
  if (!llave) return req.mode === 'navigate' ? puerta(u) : new Response('', { status: 401 });
  // pages and data revalidate every time (a republish shows at once); everything else uses the browser cache (GitHub Pages: 10 min,
  // then a cheap 304), so a gallery's hundreds of images are not downloaded again on every visit
  const r = await fetch(`${ruta}.enc`, { cache: /\.(html|json)$/.test(ruta) ? 'no-cache' : 'default' });
  if (!r.ok) return new Response('No existe en casa.', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  const buf = await r.arrayBuffer();
  try {
    const plano = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, llave, buf.slice(12));
    const ext = (ruta.split('.').pop() || '').toLowerCase();
    return new Response(plano, { headers: { 'content-type': TIPOS[ext] || 'application/octet-stream', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
  } catch {
    return req.mode === 'navigate' ? puerta(u) : new Response('', { status: 403 });
  }
}
