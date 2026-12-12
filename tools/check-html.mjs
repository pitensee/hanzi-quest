/* Проверка собранного index.html: структура, синтаксис скриптов, совпадение данных. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const dataFile = JSON.parse(fs.readFileSync(path.join(ROOT, "data/hsk1.json"), "utf8"));

const problems = [];
function check(cond, msg) { if (!cond) problems.push(msg); }

check(!/\/\*HQ:/.test(html), "в файле остались неразвёрнутые маркеры /*HQ:");
check((html.match(/<style>/g) || []).length === 1, "должен быть ровно один <style>");
check((html.match(/<script/g) || []).length >= 4, "ожидаются скрипты: данные, две библиотеки, приложение");

const dataMatch = html.match(/<script id="hq-data" type="application\/json">([\s\S]*?)<\/script>/);
check(!!dataMatch, "не найден блок id=hq-data");
if (dataMatch) {
  let parsed = null;
  try { parsed = JSON.parse(dataMatch[1].replace(/<\\\//g, "</")); }
  catch (e) { problems.push("JSON данных не парсится: " + e.message); }
  if (parsed) {
    check(parsed.words.length === dataFile.words.length, "число слов в HTML не совпадает с data/hsk1.json");
    check(parsed.sections.length === dataFile.sections.length, "число разделов не совпадает");
  }
}

const inline = [...html.matchAll(/<script(?![^>]*src=)(?![^>]*application\/json)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
check(inline.length >= 2, "ожидаются inline-скрипты (boot + приложение)");
inline.forEach((src, i) => {
  if (!src.trim()) return;
  try { new Function(src); }
  catch (e) { problems.push(`скрипт #${i} не компилируется: ${e.message}`); }
});

const fk = html.indexOf('id="root"');
check(fk >= 0, "нет контейнера #root");

// PWA: файлы на месте, манифест корректен, ссылки в HTML
const pwaFiles = [
  "manifest.webmanifest", "sw.js",
  "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png",
  "icons/apple-touch-icon-180.png", "icons/favicon-32.png"
];
pwaFiles.forEach((f) => check(fs.existsSync(path.join(ROOT, f)), `нет PWA-файла ${f}`));
try {
  const mf = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.webmanifest"), "utf8"));
  check(!!mf.name && !!mf.short_name, "манифест: нет имени");
  check(mf.start_url === "./" && mf.scope === "./", "манифест: start_url и scope");
  check(mf.display === "standalone", "манифест: display");
  check(Array.isArray(mf.icons) && mf.icons.length >= 3, "манифест: мало иконок");
  (mf.icons || []).forEach((ic) => check(fs.existsSync(path.join(ROOT, ic.src)), `манифест: нет файла ${ic.src}`));
} catch (e) {
  problems.push("манифест не парсится: " + e.message);
}
check(html.includes('rel="manifest"'), "в HTML нет ссылки на манифест");
check(html.includes('navigator.serviceWorker.register("sw.js")'), "в HTML нет регистрации service worker");
try {
  new Function(fs.readFileSync(path.join(ROOT, "sw.js"), "utf8"));
} catch (e) {
  problems.push("sw.js не компилируется: " + e.message);
}

const kb = (Buffer.byteLength(html) / 1024).toFixed(0);
console.log(`index.html ${kb} КБ; inline-скриптов ${inline.length}; слов ${dataFile.words.length}`);
if (problems.length) {
  problems.forEach((p) => console.error("  ✗ " + p));
  process.exit(1);
}
console.log("разметка и скрипты в порядке");
