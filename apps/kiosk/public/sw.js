/* Hairapp kiosk service worker: keeps the app opening and running with no network.
 * Never caches API calls, customer photos or anything cross-origin. */
const CACHE = "hairapp-kiosk-v1";
const SHELL = ["./", "./manifest.webmanifest"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return; // Supabase, fonts CDN, blobs: straight to network
  if (url.pathname.endsWith("/photo.html")) return; // the phone page must not replace the cached kiosk shell

  if (req.mode === "navigate") {
    // Network first so updates arrive; fall back to the cached shell when offline.
    e.respondWith(
      fetch(req).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put("./", copy)); return res; })
        .catch(() => caches.match("./").then((r) => r ?? Response.error())),
    );
    return;
  }
  // Built assets have hashed names: serve from cache, refresh in the background.
  e.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; });
      return hit ?? net;
    }),
  );
});
