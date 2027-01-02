"use strict";
const CACHE = "ikahive-tfu-pwa-20261230-v115";
const CORE = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icons/collab-192-v3.png",
  "./icons/collab-512-v3.png",
  "./icons/collab-maskable-512-v3.png",
  "./style.css?v=pwa33",
  "./data.js?v=8bb9840efa",
  "./thumb-availability.js?v=pwa15",
  "./pagination.js?v=pwa15",
  "./archive-filter.js?v=pwa15",
  "./content-icon-assets.js?v=pwa15",
  "./content-icons.js?v=pwa15",
  "./metadata.js?v=8bb9840efa",
  "./first-paint.js?v=pwa3",
  "./player.js?v=pwa27",
  "./embed-mode.js?v=pwa1",
  "./app.js?v=pwa24",
  "./install-app.js?v=pwa16",
  "./dev-notes.js?v=pwa23",
  "./sync.js?v=pwa21",
  "./assets/chaena.webp",
  "./assets/daon.webp",
  "./assets/gaeul.webp",
  "./assets/haum.webp",
  "./assets/ive.webp",
  "./assets/ive-640.webp",
  "./assets/jiyu.webp",
  "./assets/kiii.webp",
  "./assets/kiii-640.webp",
  "./assets/kiya.webp",
  "./assets/leeseo.webp",
  "./assets/leesol.webp",
  "./assets/liz.webp",
  "./assets/rei.webp",
  "./assets/roa.webp",
  "./assets/sarang-banner.webp",
  "./assets/sarang-banner-720.webp",
  "./assets/seoyu.webp",
  "./assets/sian.webp",
  "./assets/soee.webp",
  "./assets/sui.webp",
  "./assets/uspeer-group.webp",
  "./assets/uspeer-group-640.webp",
  "./assets/uspeer-logo.webp",
  "./assets/wonyoung.webp",
  "./assets/yujin.webp"
];
self.addEventListener("install", event => {
  // Keep the previous worker until the complete new catalog is available.
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(CORE)));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith("ikahive-tfu-pwa-") && key !== CACHE)
      .map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // never intercept external media
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).then(response => {
      if (!response.ok) throw new Error("Navigation unavailable");
      return response;
    }).catch(() => caches.open(CACHE).then(cache => cache.match("./index.html"))));
    return;
  }
  const coreUrl = CORE.find(entry => new URL(entry, self.registration.scope).href === url.href);
  if (!coreUrl) return;
  event.respondWith(caches.open(CACHE).then(async cache => {
    const hit = await cache.match(coreUrl);
    return hit || fetch(request);
  }));
});
