import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

let base = '/';
const packageVersion = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version as string;
const appVersion = process.env.VITE_APP_VERSION || packageVersion;

export default defineConfig({
  define: { 'import.meta.env.VITE_APP_VERSION': JSON.stringify(appVersion) },
  plugins: [{
    name: 'offline-app-shell',
    apply: 'build',
    configResolved(config) { base = config.base; },
    transformIndexHtml() {
      return [{ tag: 'meta', attrs: { name: 'vetklinik-version', content: appVersion }, injectTo: 'head' }];
    },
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
  event.waitUntil(caches.open(cacheName)
    .then(cache => cache.addAll(assets.map(url => new Request(url, { cache: 'reload' }))))
    .then(() => base !== '/' ? self.skipWaiting() : undefined));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(key => key.startsWith(cachePrefix) && key !== cacheName)
      .slice(0, -1).map(key => caches.delete(key)))
  ).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== 'GET') return;
  const appRoutes = [base, base + 'index.html', base + 'sahip', base + 'sahip/', base + 'guncel/'];
  if (event.request.mode === 'navigate' && appRoutes.includes(url.pathname)) {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(event.request, { cache: 'no-cache' });
        if (fresh.ok) return fresh;
        const cache = await caches.open(cacheName);
        return (await cache.match(base + 'index.html')) || fresh;
      } catch {
        const cache = await caches.open(cacheName);
        return (await cache.match(base + 'index.html')) || Response.error();
      }
    })());
  } else if (assets.includes(url.pathname)) {
    event.respondWith(caches.open(cacheName).then(cache => cache.match(url.pathname)).then(hit => hit || fetch(event.request)));
  } else if (url.pathname.startsWith(base + 'assets/')) {
    // Keep an already-open tab's hashed bundles accessible across one update.
    event.respondWith((async () => {
      const keys = (await caches.keys()).filter(key => key.startsWith(cachePrefix) && key !== cacheName).reverse();
      for (const key of keys) {
        const hit = await (await caches.open(key)).match(event.request);
        if (hit) return hit;
      }
      return fetch(event.request);
    })());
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
