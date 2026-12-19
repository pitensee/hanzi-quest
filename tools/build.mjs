/* Сборка: data/hsk1.json + src/* -> index.html (один самодостаточный файл). */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validateData, checkEmbeddedSafety } from "./lib/validate-data.mjs";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const p = (rel) => path.join(ROOT, rel);
const read = (rel) => fs.readFileSync(p(rel), "utf8");

const data = JSON.parse(read("data/hsk1.json"));
const { errors, warnings, stats } = validateData(data);

for (const w of warnings) console.log("  предупреждение: " + w);
for (const e of errors) console.error("  ОШИБКА: " + e);

console.log(
  `данные: слов ${stats.words}, уроков ${stats.lessons}, разделов ${stats.sections}, ` +
  `предложений ${stats.sentences}, слов на урок ${stats.lessonMin}–${stats.lessonMax}`
);

if (errors.length) {
  console.error(`\nсборка отменена: ${errors.length} ошибок в данных`);
  process.exit(1);
}

const rawJson = JSON.stringify(data);
const unsafe = checkEmbeddedSafety(rawJson);
if (unsafe.length) {
  for (const u of unsafe) console.error("  ОШИБКА: " + u);
  process.exit(1);
}
const safeJson = rawJson.replace(/<\//g, "<\\/").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

const app = [
  read("src/icons.js"),
  read("src/refdata.js"),
  "var HQ_CLIPS = " + read("data/audio-clips.json") + ";",
  read("src/audio.js"),
  read("src/vm.js"),
  read("src/ui.js")
].join("\n\n");

let html = read("src/shell.html");
const libs = ["react", "react-dom"].map((name) =>
  "/* " + read("src/vendor/" + name + "-LICENSE.txt") + " */\n" +
  read("src/vendor/" + name + ".production.min.js")
).join("\n");
html = html.replace("/*HQ:VENDOR*/", () => libs);
html = html.replace("/*HQ:STYLE*/", () => read("src/style.css"));
html = html.replace("/*HQ:DATA*/", () => safeJson);
html = html.replace("/*HQ:APP*/", () => app);

const out = p("index.html");
fs.writeFileSync(out, html, "utf8");
const kb = (fs.statSync(out).size / 1024).toFixed(0);
console.log(`готово: index.html — ${kb} КБ, данных ${(safeJson.length / 1024).toFixed(0)} КБ`);
