/* Аудит партий HSK 2: порядок, категории, пиньинь, примеры, иероглифы. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const p = (rel) => path.join(ROOT, rel);
const read = (rel) => fs.readFileSync(p(rel), "utf8");

const plan = JSON.parse(read("data/batches2/plan.json"));
const allowed = new Set(Array.from(read("data/hsk2-allowed-chars.txt").trim()));
const POS = new Set([
  "существительное", "глагол", "прилагательное", "наречие", "местоимение",
  "числительное", "счётное слово", "предлог", "союз", "частица",
  "приветствие", "модальный глагол", "устойчивое выражение"
]);
const PINYIN_RE = /^[a-züāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜê\s]+$/i;
const EX_PY_RE = /^[a-züāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜêÜ\s.,!?;:…'’"“”()\-]+$/i;
const ERHUA = ["男孩儿", "女孩儿", "小孩儿", "一会儿", "哪儿", "那儿", "这儿",
  "一点儿", "有点儿", "好玩儿", "面条儿"];

const charsOf = (s) => Array.from(String(s || "")).filter((c) => /[\u4e00-\u9fff]/.test(c));
const base = (s) => String(s || "").normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").replace(/ü/g, "v")
  .replace(/\s+/g, "").toLowerCase();
const TONES = {
  1: "āēīōūǖ", 2: "áéíóúǘ", 3: "ǎěǐǒǔǚ", 4: "àèìòùǜ"
};
function toneOf(s) {
  for (const ch of s) {
    for (const t of [1, 2, 3, 4]) if (TONES[t].includes(ch)) return t;
  }
  return 5;
}
function stripChar(ch) {
  return ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ü/g, "v");
}
// Тон, который записан в источнике для очередного слога записи.
function sourceTones(sourcePy, recPy) {
  const src = String(sourcePy || "").replace(/\s+/g, "");
  let pos = 0;
  return String(recPy || "").trim().split(/\s+/).map((syl) => {
    const target = base(syl);
    let got = "", tone = 5;
    while (pos < src.length && got.length < target.length) {
      const ch = src[pos++];
      const b = stripChar(ch);
      if (!b) continue;
      got += b;
      const t = toneOf(ch);
      if (t !== 5) tone = t;
    }
    return { base: got, tone, ok: got === target };
  });
}

const problems = [];
const warnings = [];
const records = [];
const files = fs.readdirSync(p("data/batches2")).filter((f) => /^batch-\d+\.json$/.test(f)).sort();
const expected = plan.words;

files.forEach((f) => {
  let list;
  try { list = JSON.parse(fs.readFileSync(p("data/batches2/" + f), "utf8")); }
  catch (e) { problems.push(`${f}: JSON не парсится: ${e.message}`); return; }
  if (!Array.isArray(list)) { problems.push(`${f}: ожидался массив`); return; }
  list.forEach((r, i) => records.push({ ...r, _file: f, _i: i }));
});

if (records.length !== expected.length) {
  problems.push(`записей ${records.length}, ожидалось ${expected.length}`);
}

const seen = new Set();
records.forEach((r, i) => {
  const at = `${r._file}[${r._i}] ${r.zh || "?"}`;
  const exp = expected[i];
  if (!exp) { problems.push(`${at}: лишняя запись`); return; }
  if (r.zh !== exp.zh) problems.push(`${at}: порядок/слово (ожидалось ${exp.zh})`);
  if (seen.has(r.zh)) problems.push(`${at}: дубликат`); else seen.add(r.zh);
  if (r.cat !== exp.cat) problems.push(`${at}: категория «${r.cat}», ожидалась «${exp.cat}»`);
  if (!r.py) problems.push(`${at}: нет py`);
  if (!r.ru) problems.push(`${at}: нет ru`);
  if (r.zh && r.py) {
    const chars = Array.from(r.zh).length;
    const syls = r.py.trim().split(/\s+/).filter(Boolean).length;
    const erhua = Array.from(r.zh).includes("儿");
    if (!(syls === chars || (erhua && syls === chars - 1))) {
      problems.push(`${at}: слогов ${syls}, иероглифов ${chars} («${r.py}»)`);
    }
    if (!PINYIN_RE.test(r.py)) problems.push(`${at}: недопустимые символы в py «${r.py}»`);
    if (base(r.py) !== base(exp.py)) problems.push(`${at}: пиньинь не совпадает с источником (${exp.py} / ${r.py})`);
    else {
      sourceTones(exp.py, r.py).forEach((s, si) => {
        if (!s.ok) problems.push(`${at}: слог ${si + 1} не совпал с источником`);
        const rec = r.py.trim().split(/\s+/)[si] || "";
        if (toneOf(rec) !== s.tone) {
          problems.push(`${at}: тон слога ${si + 1} — ${toneOf(rec)}, в источнике ${s.tone} («${r.py}»)`)
        }
      });
    }
  }
  if (r.pos) {
    r.pos.split(",").map((s) => s.trim()).filter(Boolean).forEach((x) => {
      if (!POS.has(x)) problems.push(`${at}: неизвестная часть речи «${x}»`);
    });
  } else problems.push(`${at}: нет pos`);
  if (!r.ex || !r.ex.zh || !r.ex.py || !r.ex.ru) { problems.push(`${at}: неполный пример`); return; }
  const exChars = charsOf(r.ex.zh);
  if (exChars.length < 4 || exChars.length > 10) {
    problems.push(`${at}: длина примера ${exChars.length} («${r.ex.zh}»)`);
  }
  if (!r.ex.zh.includes(r.zh)) problems.push(`${at}: пример не содержит слово`);
  if (!/[。！？]$/.test(r.ex.zh.trim())) problems.push(`${at}: пример не заканчивается 。！？`);
  const bad = exChars.filter((c) => !allowed.has(c));
  if (bad.length) problems.push(`${at}: иероглифы вне уровня: ${bad.join(" ")} («${r.ex.zh}»)`);
  let erhua = 0;
  ERHUA.forEach((w) => {
    let i = r.ex.zh.indexOf(w);
    while (i >= 0) { erhua++; i = r.ex.zh.indexOf(w, i + w.length); }
  });
  const exSyl = String(r.ex.py).replace(/[^\p{L}\s]/gu, "").trim().split(/\s+/).filter(Boolean).length;
  if (exSyl !== exChars.length - erhua) {
    problems.push(`${at}: слогов в ex.py ${exSyl}, ожидалось ${exChars.length - erhua} («${r.ex.py}»)`);
  }
  if (!EX_PY_RE.test(r.ex.py)) warnings.push(`${at}: странные символы в ex.py «${r.ex.py}»`);
  if (/\d/.test(r.ex.py)) problems.push(`${at}: цифры в ex.py`);
  if (r.note && r.note.length > 120) warnings.push(`${at}: note длиннее 120 символов`);
});

expected.forEach((w) => { if (!seen.has(w.zh)) problems.push(`пропущено слово ${w.zh}`); });

const summary = {
  records: records.length,
  expected: expected.length,
  problems: problems.length,
  warnings: warnings.length
};
console.log(`партии HSK 2: записей ${summary.records} из ${summary.expected}, проблем ${summary.problems}, предупреждений ${summary.warnings}`);
problems.slice(0, 40).forEach((x) => console.error("  ✗ " + x));
if (problems.length > 40) console.error(`  … и ещё ${problems.length - 40}`);
warnings.slice(0, 15).forEach((x) => console.warn("  · " + x));
if (problems.length) process.exit(1);
console.log("партии HSK 2 в порядке");
