import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

let base = '/';

export default defineConfig({
  plugins: [{
    name: 'offline-app-shell',
    apply: 'build',
    configResolved(config) { base = config.base; },
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const assets = Object.keys(bundle).filter(name => name !== 'index.html').sort();
        const publicFiles = ['manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png',
          'previews/calendar.webp', 'previews/patients.webp', 'previews/care.webp'];
        const hash = createHash('sha256').update(base).update(JSON.stringify(Object.keys(bundle).sort()));
        for (const item of Object.values(bundle)) hash.update(item.type === 'asset' ? item.source : item.code);
        for (const file of publicFiles) hash.update(readFileSync(new URL('./public/' + file, import.meta.url)));
        const revision = hash.digest('hex').slice(0, 16);
        this.emitFile({
          type: 'asset',
          fileName: 'sw.js',
          source: `
const base = ${JSON.stringify(base)};
const cachePrefix = 'vetklinik-shell:' + base + ':';
const cacheName = cachePrefix + '${revision}';
const assets = ${JSON.stringify(['index.html', ...publicFiles, ...assets].map(name => base + name))};
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(assets.map(url => new Request(url, { cache: 'reload' })))));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(key => key.startsWith(cachePrefix) && key !== cacheName).map(key => caches.delete(key)))
  ).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== 'GET') return;
  if (event.request.mode === 'navigate' && [base, base + 'sahip', base + 'sahip/'].includes(url.pathname)) {
    event.respondWith(caches.open(cacheName).then(cache => cache.match(base + 'index.html')).then(hit => hit || fetch(event.request)));
  } else if (assets.includes(url.pathname)) {
    event.respondWith(caches.open(cacheName).then(cache => cache.match(url.pathname)).then(hit => hit || fetch(event.request)));
  }
});
self.addEventListener('push', event => {
  if (!event.data) return;
  try {
    const payload = event.data.json();
    if (typeof payload.title !== 'string' || typeof payload.body !== 'string' || typeof payload.tag !== 'string') return;
    event.waitUntil(self.registration.showNotification(payload.title, {
      body: payload.body, tag: payload.tag, icon: base + 'icon-192.png',
    }));
  } catch {
    // Ignore push messages without a valid notification payload.
  }
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(base + 'sahip' + (base === '/' ? '' : '/')));
});
`,
        });
      },
    },
  }],
});
