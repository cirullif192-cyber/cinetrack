/* Cinetrack service worker — cache-busting forte.
   - index.html e navigazioni: network-first (la nuova versione arriva subito)
   - icone e manifest: cache-first
   - MAI cachare api.github.com, JustWatch, iTunes o dati personali */
const VERSION = "cinetrack-v31";
const STATIC_CACHE = VERSION + "-static";
const STATIC_ASSETS = ["manifest.json", "icon-192.png", "icon-512.png"];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(STATIC_CACHE)
      .then(cache => cache.addAll(STATIC_ASSETS))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== STATIC_CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Dati personali e API esterne: mai in cache, sempre rete.
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes("data.json")) return;

  const isNavigation = req.mode === "navigate"
    || url.pathname.endsWith("/")
    || url.pathname.endsWith("/index.html")
    || url.pathname.endsWith("index.html");

  if (isNavigation) {
    // Network-first: l'app in home riceve subito la nuova versione.
    event.respondWith(
      fetch(req, { cache: "no-store" })
        .then(res => {
          const copy = res.clone();
          caches.open(STATIC_CACHE).then(cache => cache.put("index.html", copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match("index.html").then(hit => hit || caches.match(req)))
    );
    return;
  }

  if (url.pathname.endsWith("/luoghi.json") || url.pathname.endsWith("luoghi.json")) {
    // Dataset luoghi pubblico: network-first, cache come riserva offline.
    event.respondWith(
      fetch(req, { cache: "no-cache" })
        .then(res => {
          const copy = res.clone();
          caches.open(STATIC_CACHE).then(cache => cache.put("luoghi.json", copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match("luoghi.json"))
    );
    return;
  }

  const isStatic = STATIC_ASSETS.some(name => url.pathname.endsWith("/" + name) || url.pathname.endsWith(name));
  if (isStatic) {
    // Cache-first solo per icone e manifest, con aggiornamento in background.
    event.respondWith(
      caches.match(req).then(hit => {
        const network = fetch(req).then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(STATIC_CACHE).then(cache => cache.put(req, copy)).catch(() => {});
          }
          return res;
        }).catch(() => hit);
        return hit || network;
      })
    );
    return;
  }

  // Tutto il resto same-origin: rete, senza cache.
  event.respondWith(fetch(req));
});
