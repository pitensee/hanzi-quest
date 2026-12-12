/* HANZI QUEST — service worker.
   После первого визита сайт открывается без интернета: ядро и React лежат в кэше,
   шрифты кэшируются по мере использования. При смене иконок или манифеста
   поднимите VERSION — старый кэш удалится при активации. */
var VERSION = "hq-v1";
var BASE = new URL("./", self.location.href).href;
var CORE = [
  BASE,
  BASE + "index.html",
  BASE + "manifest.webmanifest",
  BASE + "icons/icon-192.png",
  BASE + "icons/icon-512.png",
  BASE + "icons/icon-maskable-512.png",
  BASE + "icons/apple-touch-icon-180.png",
  BASE + "icons/favicon-32.png"
];
var CDN = [
  "https://cdnjs.cloudflare.com/ajax/libs/react/18.3.1/umd/react.production.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.3.1/umd/react-dom.production.min.js"
];

function put(req, res) {
  if (!res || (!res.ok && res.type !== "opaque")) return res;
  var copy = res.clone();
  caches.open(VERSION).then(function (c) { c.put(req, copy); })["catch"](function () { });
  return res;
}

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) {
    var jobs = CORE.map(function (url) { return c.add(url); });
    // React с CDN нужен офлайну; если сеть не пустила — не валим установку.
    CDN.forEach(function (url) { jobs.push(c.add(url)["catch"](function () { })); });
    return Promise.all(jobs);
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) {
      return caches.delete(k);
    }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var same = new URL(req.url).origin === self.location.origin;

  // Страница: сначала сеть, при офлайне — кэш.
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).then(function (res) {
      return put(req, res);
    })["catch"](function () {
      return caches.match(req).then(function (hit) {
        return hit || caches.match(BASE + "index.html");
      });
    }));
    return;
  }

  // Свои файлы и аудио: сначала кэш.
  if (same) {
    e.respondWith(caches.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) { return put(req, res); });
    }));
    return;
  }

  // CDN и шрифты: кэш, затем сеть.
  e.respondWith(caches.match(req).then(function (hit) {
    if (hit) return hit;
    return fetch(req).then(function (res) { return put(req, res); });
  })["catch"](function () {
    return new Response("", { status: 504, statusText: "offline" });
  }));
});
