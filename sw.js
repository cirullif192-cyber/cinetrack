/* Cinetrack service worker — cache-busting forte.
   - index.html e navigazioni: network-first (la nuova versione arriva subito)
   - icone e manifest: cache-first
   - MAI cachare api.github.com, JustWatch, iTunes o dati personali */
const VERSION = "cinetrack-v32";
const STATIC_CACHE = VERSION + "-static";
const STATIC_ASSETS = ["manifest.json", "icon-192.png", "icon-512.png"];
const IMAGE_CACHE = "cinetrack-images-v1";
const IMAGE_HOSTS = new Set(["images.justwatch.com", "image.tmdb.org", "is1-ssl.mzstatic.com", "is2-ssl.mzstatic.com", "is3-ssl.mzstatic.com", "is4-ssl.mzstatic.com", "is5-ssl.mzstatic.com", "i.ytimg.com"]);
let imageWrites = 0;
async function trimImageCache(cache){
  const keys = await cache.keys();
  if (keys.length > 900) await Promise.all(keys.slice(0, keys.length - 900).map(req => cache.delete(req)));
}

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
      .then(keys => Promise.all(keys.filter(k => k !== STATIC_CACHE && k !== IMAGE_CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Copertine e miniature pubbliche: cache-first con aggiornamento in background.
  if (req.destination === "image" && IMAGE_HOSTS.has(url.hostname)) {
    event.respondWith((async () => {
      const cache = await caches.open(IMAGE_CACHE);
      const hit = await cache.match(req);
      const network = fetch(req).then(async res => {
        if (res && (res.ok || res.type === "opaque")) {
          await cache.put(req, res.clone());
          if (++imageWrites % 80 === 0) await trimImageCache(cache);
        }
        return res;
      }).catch(() => hit);
      if (hit) { event.waitUntil(network.catch(() => {})); return hit; }
      return network;
    })());
    return;
  }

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
    // Dataset luoghi pubblico: cache-first, aggiornamento in background.
    event.respondWith((async () => {
      const cache = await caches.open(STATIC_CACHE);
      const hit = await cache.match("luoghi.json");
      const network = fetch(req, { cache: "no-cache" }).then(async res => {
        if (res && res.ok) await cache.put("luoghi.json", res.clone());
        return res;
      }).catch(() => hit);
      if (hit) { event.waitUntil(network.catch(() => {})); return hit; }
      return network;
    })());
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
