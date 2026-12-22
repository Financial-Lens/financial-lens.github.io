/* Financial Lens service worker.
   The app is entirely client-side, so the whole thing can be cached and run
   with no network at all. Bump CACHE when app.js changes to force a refresh. */
const CACHE = "lens-v76-combined";
const SHELL = [
  "./", "./index.html", "./bridge.js", "./shell.js", "./boot.js", "./fonts/fonts.css", "./classic/app.js", "./lite/app.js", "./lite/app.css", "./manifest.webmanifest",
  "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png", "./apple-touch-icon.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  // Never touch anything but plain GETs: the Anthropic calls are POSTs and must
  // always go to the network, and a cached API response would be wrong anyway.
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.hostname === "api.anthropic.com") return;

  // Fonts: use the cached copy when there is one, otherwise fetch and keep it,
  // so the app keeps its typography offline instead of falling back.
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        return res;
      }).catch(() => hit))
    );
    return;
  }

  // App shell: network first, so a new app.js is used the moment it's in the folder
  // (the local server is always there); the cached copy is only for offline use.
  if (url.origin === self.location.origin) {
    e.respondWith(
      fetch(req, { cache: "no-store" }).then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match(req))
    );
  }
});
