/* Astrea offline cache.
   The page itself: network first, so updates arrive as soon as there is signal; the cached copy when there is none.
   React, fonts and icons: cache first (they never change at a given URL). Bump VERSION to drop old caches. */
const VERSION = "astrea-v13";
const SHELL = [
  "./", "./index.html", "./manifest.webmanifest", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/apple-touch-icon.png",
  "https://cdnjs.cloudflare.com/ajax/libs/react/18.3.1/umd/react.production.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.3.1/umd/react-dom.production.min.js"
];

self.addEventListener("install", e => {
  /* cache.add() refuses the opaque responses a cross-site CDN gives, so fetch and put each file instead. */
  e.waitUntil(caches.open(VERSION).then(c => Promise.all(SHELL.map(u =>
    fetch(new Request(u, {mode: u.startsWith("http") ? "no-cors" : "same-origin"})).then(res => (res.ok || res.type === "opaque") && c.put(u, res)).catch(() => {}))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const page = req.mode === "navigate" || (url.origin === location.origin && url.pathname.endsWith(".html"));
  if (page){
    /* no-cache: always ask GitHub whether the page changed, never take a copy sitting in the browser's own cache. */
    e.respondWith(fetch(new Request(req.url, {cache: "no-cache", credentials: "same-origin"})).then(res => { const copy = res.clone(); caches.open(VERSION).then(c => c.put("./index.html", copy)); return res; })
      .catch(() => caches.match("./index.html").then(r => r || caches.match("./"))));
    return;
  }
  const cacheable = url.origin === location.origin || /(^|\.)(cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(url.hostname);
  if (!cacheable) return;
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
    if (res.ok || res.type === "opaque"){ const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
    return res;
  })));
});
