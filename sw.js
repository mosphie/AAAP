// AAT service worker: makes the app installable and quick to open.
// It caches only AAT's own files. It never caches or reads database, sign-in or map traffic,
// and never stores personal data.
const VERSION = "aat-2026-12-20c";
const SHELL = ["./", "index.html", "config.js", "frame-guard.js", "manifest.webmanifest",
  "js/app.js", "js/core.js", "js/store.js", "js/browse.js", "js/list.js", "js/activity.js", "js/profile.js", "js/admin.js", "js/legal.js", "js/security.js", "js/monitor.js", "js/charts.js", "js/chat.js", "js/trust.js", "js/dashboard.js", "js/sell.js", "js/watch.js",
  "fonts/Inter-Regular.woff", "fonts/Inter-Medium.woff", "fonts/Inter-SemiBold.woff", "fonts/Inter-Bold.woff",
  "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png", "icons/favicon-32.png"];

self.addEventListener("install", (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return; // database, maps, CDNs: straight to the network
  // Network first, so updates arrive straight away; the cached copy is used only when offline.
  // "no-cache" asks GitHub whether a file changed, so a new config.js or app version shows on the next load.
  const net = e.request.mode === "navigate" ? fetch(e.request) : fetch(e.request, { cache: "no-cache" });
  e.respondWith(net.then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request).then((r) => r || caches.match("index.html"))));
});
