// Clear Night opens without internet too. The version changes by itself on every publish.
const VERSION = 'clear-night-dev';
const SHELL = ['./', 'index.html', 'styles.css', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'js/app.js', 'js/astro.js', 'js/chart.js', 'js/compare.js', 'js/data.js', 'js/events.js', 'js/weather.js', 'js/i18n.js', 'js/maps.js', 'js/roof.js', 'js/sky.js', 'js/tonight.js', 'js/util.js', 'js/win.js', 'data/sky.json', 'data/cams.json', 'data/targets.json', 'data/world.json'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'no-cache' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('clear-night') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET') return;
  if (['fonts.googleapis.com', 'fonts.gstatic.com'].includes(u.hostname)) { e.respondWith(caches.open(VERSION).then(async c => (await c.match(e.request)) || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }))); return; }
  if (u.origin !== location.origin) return; // weather always comes from the network
  if (u.pathname.endsWith('.json')) { e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request))); return; } // big files, kept until the next version: when the shape of one changes, give it a new name
  const saved = () => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : undefined));
  const net = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const k = r.clone(); caches.open(VERSION).then(c => c.put(e.request, k)); } return r; });
  // no internet, or very slow internet: the saved copy
  e.respondWith(Promise.race([net, new Promise((_, no) => setTimeout(no, 4000))]).catch(() => saved().then(r => r || net)));
});
