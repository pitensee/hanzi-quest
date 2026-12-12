/* Разбор официального списка HSK 1: нормализация разметки силлабуса и нарезка на партии. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const p = (rel) => path.join(ROOT, rel);

const raw = fs.readFileSync(p("data/hsk1-source.txt"), "utf8").split(/\r?\n/);
const BATCH = 50;

const cleaned = [];
const seen = new Map();
const changes = [];

raw.forEach((line, i) => {
  const src = line.trim();
  if (!src) return;
  let zh = src
    .replace(/[（(]/g, "").replace(/[）)]/g, "")
    .replace(/[0-9]+$/, "")
    .trim();
  if (zh !== src) changes.push(`${src} -> ${zh}`);
  if (seen.has(zh)) {
    changes.push(`ДУБЛИКАТ ${zh} (строки ${seen.get(zh)} и ${i + 1})`);
    return;
  }
  seen.set(zh, i + 1);
  cleaned.push(zh);
});

fs.mkdirSync(p("data/batches"), { recursive: true });
fs.writeFileSync(p("data/hsk1-clean.txt"), cleaned.join("\n") + "\n", "utf8");

const total = cleaned.length;
const batches = Math.ceil(total / BATCH);
for (let b = 0; b < batches; b++) {
  const slice = cleaned.slice(b * BATCH, (b + 1) * BATCH);
  const name = `batch-${String(b + 1).padStart(2, "0")}.txt`;
  fs.writeFileSync(p("data/batches/" + name), slice.join("\n") + "\n", "utf8");
}

console.log(`слов в источнике: ${raw.filter((l) => l.trim()).length}`);
console.log(`после очистки: ${total}, партий: ${batches} по ${BATCH}`);
if (changes.length) {
  console.log("нормализация:");
  changes.forEach((c) => console.log("  · " + c));
}
const chars = new Set();
cleaned.forEach((w) => Array.from(w).forEach((c) => chars.add(c)));
console.log(`уникальных иероглифов в наборе: ${chars.size}`);
