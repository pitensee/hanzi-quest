/* Проверка sw.js без браузера: заглушки CacheStorage, fetch и Response.
   Проверяет установку ядра, офлайн-навигацию, выдачу CDN из кэша и чистку версий. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const swSrc = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");

const BASE = "https://example.github.io/hanzi-quest/";
const VERSION = "hq-v1";
const boxes = new Map();
let online = true;
let pass = 0;
const fails = [];

function ok(cond, msg) {
  if (cond) pass++;
  else fails.push(msg);
}

class Res {
  constructor(body, opts) {
    this.body = body;
    this.status = (opts && opts.status) || 200;
    this.ok = this.status < 400;
    this.type = "basic";
  }
  clone() { return new Res(this.body, { status: this.status }); }
}

const abs = (u) => new URL(u, BASE).href;

async function network(input) {
  if (!online) throw new Error("offline");
  return new Res("NET:" + (typeof input === "string" ? input : input.url));
}

const handlers = {};
const self = {
  location: { href: BASE + "sw.js", origin: new URL(BASE).origin },
  registration: { scope: BASE },
  addEventListener(type, fn) { handlers[type] = fn; },
  skipWaiting: () => Promise.resolve(),
  clients: { claim: () => Promise.resolve() }
};

const caches = {
  async open(name) {
    if (!boxes.has(name)) boxes.set(name, new Map());
    const box = boxes.get(name);
    return {
      async add(url) { const res = await network(abs(url)); box.set(abs(url), res.body); },
      async put(req, res) { box.set(abs(req.url || req), res.body); },
      async match(req) {
        const url = abs(req.url || req);
        return box.has(url) ? new Res(box.get(url)) : undefined;
      }
    };
  },
  async match(req) {
    const url = abs(req.url || req);
    for (const box of boxes.values()) {
      if (box.has(url)) return new Res(box.get(url));
    }
    return undefined;
  },
  async keys() { return Array.from(boxes.keys()); },
  async delete(name) { return boxes.delete(name); }
};

function fire(type, event) {
  let promise = null;
  handlers[type](Object.assign(event, {
    waitUntil(p) { promise = p; }
  }));
  return promise;
}

async function request(url, mode) {
  let promise = null;
  handlers.fetch({
    request: { url: abs(url), method: "GET", mode: mode || "no-cors" },
    respondWith(p) { promise = p; }
  });
  return promise;
}

new Function("self", "caches", "fetch", "Response", "URL", swSrc)(
  self, caches, network, Res, URL
);

ok(typeof handlers.install === "function", "sw.js: есть обработчик install");
ok(typeof handlers.activate === "function", "sw.js: есть обработчик activate");
ok(typeof handlers.fetch === "function", "sw.js: есть обработчик fetch");

await fire("install", {});
const box = boxes.get(VERSION);
ok(!!box && box.size >= 6, `sw.js: ядро в кэше (${box ? box.size : 0} файлов)`);
ok(box.has(abs(BASE)), "sw.js: главная страница в кэше");
ok(box.has(abs(BASE + "index.html")), "sw.js: index.html в кэше");
ok(box.has(abs(BASE + "icons/icon-192.png")), "sw.js: иконки в кэше");
ok(box.has("https://cdnjs.cloudflare.com/ajax/libs/react/18.3.1/umd/react.production.min.js"),
  "sw.js: React с CDN в кэше");

boxes.set("hq-v0", new Map([["https://old", "old"]]));
await fire("activate", {});
ok(!boxes.has("hq-v0"), "sw.js: старая версия кэша удалена");
ok(boxes.has(VERSION), "sw.js: текущая версия кэша осталась");

const live = await request(BASE, "navigate");
ok(live.body === "NET:" + BASE, "sw.js: навигация онлайн идёт в сеть");

online = false;
const offlineNav = await request(BASE, "navigate");
ok(offlineNav.body === "NET:" + BASE, "sw.js: офлайн-навигация берёт кэш");
const offlineIcon = await request(BASE + "icons/icon-192.png");
ok(offlineIcon.body === "NET:" + abs(BASE + "icons/icon-192.png"), "sw.js: офлайн-иконка из кэша");
const offlineReact = await request("https://cdnjs.cloudflare.com/ajax/libs/react/18.3.1/umd/react.production.min.js");
ok(offlineReact.body.indexOf("NET:") === 0, "sw.js: офлайн-React из кэша");
const unknown = await request("https://cdn.example.com/unknown.js");
ok(unknown.status === 504, "sw.js: неизвестный офлайн-запрос даёт 504");

console.log(`проверок service worker: ${pass}, провалено: ${fails.length}`);
if (fails.length) {
  fails.forEach((f) => console.error("  ✗ " + f));
  process.exit(1);
}
console.log("service worker в порядке");
