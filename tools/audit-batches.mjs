/* Аудит готовых партий: порядок, уникальность, примеры, иероглифы, слоги, категории. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const p = (rel) => path.join(ROOT, rel);

const CATS = ["Приветствия и вежливость", "Местоимения и вопросы", "Семья и люди", "Дом и вещи",
  "Еда и напитки", "Числа и количество", "Время и даты", "Учёба и работа",
  "Город и транспорт", "Места и направления", "Действия", "Прилагательные",
  "Погода и природа", "Служебные слова"];
const POS = ["существительное", "глагол", "прилагательное", "наречие", "местоимение",
  "числительное", "счётное слово", "предлог", "союз", "частица", "приветствие",
  "модальный глагол", "устойчивое выражение"];

const all = fs.readFileSync(p("data/hsk1-clean.txt"), "utf8").split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
const chars = new Set();
all.forEach((w) => Array.from(w).forEach((c) => chars.add(c)));
const ALLOW = new Set(["小明"]);

const dir = p("data/batches");
const files = fs.readdirSync(dir).filter((f) => /^batch-\d+\.json$/.test(f)).sort();
let total = 0;
const problems = [];

for (const f of files) {
  const n = f.match(/\d+/)[0];
  const txtName = `batch-${n}.txt`;
  const words = fs.readFileSync(path.join(dir, txtName), "utf8").split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  let list;
  try { list = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")); }
  catch (e) { problems.push(`${f}: битый JSON — ${e.message}`); continue; }
  total += list.length;
  if (list.length !== words.length) problems.push(`${f}: записей ${list.length}, в списке ${words.length}`);
  const seen = new Set();
  list.forEach((r, i) => {
    const at = `${f}[${i}] «${r && r.zh}»`;
    if (!r || typeof r !== "object") { problems.push(`${f}[${i}]: не объект`); return; }
    if (r.zh !== words[i]) problems.push(`${at}: ожидалось «${words[i]}» из списка`);
    if (seen.has(r.zh)) problems.push(`${at}: дубликат`);
    seen.add(r.zh);
    if (!r.py) problems.push(`${at}: нет py`);
    else {
      if (/\d/.test(r.py)) problems.push(`${at}: цифры в py`);
      const syl = r.py.trim().split(/\s+/).filter(Boolean);
      const han = Array.from(r.zh || "").length;
      if (!Array.from(r.zh || "").includes("儿") && syl.length !== han) {
        problems.push(`${at}: слогов ${syl.length}, иероглифов ${han}`);
      }
    }
    if (!r.ru) problems.push(`${at}: нет перевода`);
    else if (/[.!?]$/.test(r.ru)) problems.push(`${at}: перевод с точкой в конце`);
    if (!POS.includes(r.pos)) problems.push(`${at}: pos «${r.pos}» вне списка`);
    if (!CATS.includes(r.cat)) problems.push(`${at}: cat «${r.cat}» вне списка`);
    if (!r.ex) { problems.push(`${at}: нет примера`); return; }
    const exHan = Array.from(r.ex.zh || "").filter((c) => /[\u4e00-\u9fff]/.test(c)).length;
    if (r.ex.zh && !r.ex.zh.includes(r.zh)) problems.push(`${at}: пример не содержит слово`);
    if (exHan < 4 || exHan > 10) problems.push(`${at}: длина примера ${exHan} иероглифов`);
    if (!/^[。！？]$/.test(String(r.ex.zh || "").slice(-1))) problems.push(`${at}: пример не кончается на 。！？`);
    Array.from(r.ex.zh || "").forEach((c) => {
      if (/[\u4e00-\u9fff]/.test(c) && !chars.has(c) && !ALLOW.has(r.zh)) {
        // имя 小明 может встречаться внутри фразы
        const inName = /小|明/.test(c) && /小明/.test(r.ex.zh);
        if (!inName) problems.push(`${at}: в примере иероглиф ${c} вне HSK 1`);
      }
    });
    if (!r.ex.ru) problems.push(`${at}: нет перевода примера`);
    if (r.note && Array.from(r.note).length > 140) problems.push(`${at}: длинная note`);
  });
  console.log(`${f}: ${list.length} записей ✓`);
}

console.log(`итого записей: ${total} из ${all.length}`);
if (problems.length) {
  console.error(`проблемы (${problems.length}):`);
  problems.slice(0, 50).forEach((x) => console.error("  · " + x));
  if (problems.length > 50) console.error(`  … и ещё ${problems.length - 50}`);
  process.exit(1);
}
console.log("партии чистые");
