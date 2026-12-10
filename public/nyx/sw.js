// Minimal service worker: App-Shell offline, CDN-Libs und VRM-Dateien nach dem ersten Laden gecacht.
const V = 'nyx-app-v2';
const SHELL = ['./app.html', './manifest.webmanifest', './icon-192.png', './icon-512.png',
  './js/main.js', './js/stage.js', './js/avatars.js', './js/intro.js', './js/xr.js', './js/speech.js', './js/dialog.js', './js/brain.js', './js/rules.js', './js/personas.js', './js/util.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  const isVrm = /\.vrm$/i.test(u.pathname);
  const isCdn = u.hostname === 'cdn.jsdelivr.net' && !/web-llm/.test(u.pathname);   // WebLLM (6 MB) nicht in den SW-Cache
  const isShell = u.origin === location.origin && !isVrm;
  if (!isVrm && !isCdn && !isShell) return;
  if (isVrm || isCdn) {   // cache first (VRM-URLs sind mit Commit festgenagelt)
    e.respondWith(caches.open(V).then(async c => {
      const hit = await c.match(r); if (hit) return hit;
      const res = await fetch(r);
      if (res.ok && (res.type === 'basic' || res.type === 'cors')) c.put(r, res.clone()).catch(() => {});
      return res;
    }));
  } else {        // App-Shell: network first, offline aus dem Cache
    e.respondWith(fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; }).catch(() => caches.match(r, { ignoreSearch: true })));
  }
});
