/* Слияние партий в data/hsk1.json: слова, категории, уроки, разделы. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const p = (rel) => path.join(ROOT, rel);
const readLines = (rel) => fs.readFileSync(p(rel), "utf8").split(/\r?\n/).map((s) => s.trim()).filter(Boolean);

const LESSON_MAX = 12;
const LESSON_MIN = 6;

// Порядок разделов и категорий. Уроки строятся внутри раздела.
const PLAN = [
  { id: "hsk1-s1", title: "Первые слова", zh: "入门", cats: ["Приветствия и вежливость", "Местоимения и вопросы"] },
  { id: "hsk1-s2", title: "Люди и дом", zh: "家人", cats: ["Семья и люди", "Дом и вещи"] },
  { id: "hsk1-s3", title: "Еда и счёт", zh: "饮食", cats: ["Еда и напитки", "Числа и количество"] },
  { id: "hsk1-s4", title: "Время и учёба", zh: "时间", cats: ["Время и даты", "Учёба и работа"] },
  { id: "hsk1-s5", title: "Город", zh: "城市", cats: ["Город и транспорт", "Места и направления"] },
  { id: "hsk1-s6", title: "Действия и признаки", zh: "功能", cats: ["Действия", "Прилагательные", "Погода и природа", "Служебные слова"] }
];
const ALL_CATS = PLAN.flatMap((s) => s.cats);

const clean = readLines("data/hsk1-clean.txt");
const cleanSet = new Set(clean);
const dir = p("data/batches");
const files = fs.readdirSync(dir).filter((f) => /^batch-\d+\.json$/.test(f)).sort();
if (!files.length) { console.error("нет файлов данных в data/batches"); process.exit(1); }

const records = [];
for (const f of files) {
  const list = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
  if (!Array.isArray(list)) { console.error(`${f}: ожидался массив`); process.exit(1); }
  list.forEach((r, i) => records.push({ ...r, _file: f, _i: i }));
}

const problems = [];
if (records.length !== clean.length) problems.push(`записей ${records.length}, в списке ${clean.length}`);

const seen = new Map();
records.forEach((r, i) => {
  if (!r.zh) { problems.push(`#${i}: нет zh`); return; }
  if (seen.has(r.zh)) problems.push(`дубликат ${r.zh} (${seen.get(r.zh)} и ${r._file}[${r._i}])`);
  seen.set(r.zh, `${r._file}[${r._i}]`);
  if (!cleanSet.has(r.zh)) problems.push(`${r._file}[${r._i}]: «${r.zh}» вне официального списка`);
  ["py", "ru", "pos", "cat"].forEach((k) => { if (!r[k]) problems.push(`${r.zh}: нет ${k}`); });
  if (!r.ex || !r.ex.zh || !r.ex.py || !r.ex.ru) problems.push(`${r.zh}: неполный пример`);
  if (r.cat && !ALL_CATS.includes(r.cat)) problems.push(`${r.zh}: неизвестная категория «${r.cat}»`);
  if (r.zh && r.ex && r.ex.zh && !r.ex.zh.includes(r.zh)) problems.push(`${r.zh}: пример не содержит слово`);
});
clean.forEach((w) => { if (!seen.has(w)) problems.push(`пропущено слово: ${w}`); });

if (problems.length) {
  console.error(`проблемы в партиях (${problems.length}):`);
  problems.slice(0, 40).forEach((x) => console.error("  · " + x));
  if (problems.length > 40) console.error(`  … и ещё ${problems.length - 40}`);
  process.exit(1);
}

const byCat = new Map(ALL_CATS.map((c) => [c, []]));
records.forEach((r) => byCat.get(r.cat).push(r));

function balancedChunks(list) {
  if (list.length <= LESSON_MAX) return [list];
  const k = Math.ceil(list.length / LESSON_MAX);
  const size = Math.ceil(list.length / k);
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

const sections = [];
const lessons = [];
let num = 0;

PLAN.forEach((sec) => {
  const pool = [];
  sec.cats.forEach((c) => byCat.get(c).forEach((w) => pool.push(w)));
  const chunks = balancedChunks(pool);
  const secLessons = [];
  const titleCount = new Map();
  chunks.forEach((chunk) => {
    const cats = [];
    chunk.forEach((w) => { if (cats.indexOf(w.cat) < 0) cats.push(w.cat); });
    const title0 = cats.length === 1 ? cats[0] : cats.slice(0, 2).join(" · ");
    titleCount.set(title0, (titleCount.get(title0) || 0) + 1);
  });
  const titleSeen = new Map();
  chunks.forEach((chunk) => {
    num++;
    const id = "hsk1-l" + String(num).padStart(2, "0");
    const cats = [];
    chunk.forEach((w) => { if (cats.indexOf(w.cat) < 0) cats.push(w.cat); });
    const title0 = cats.length === 1 ? cats[0] : cats.slice(0, 2).join(" · ");
    let title = title0;
    if (titleCount.get(title0) > 1) {
      const k = (titleSeen.get(title0) || 0) + 1;
      titleSeen.set(title0, k);
      title = title0 + " · " + k;
    }
    const lesson = {
      id, n: num, title, zh: sec.zh,
      words: chunk.map((w) => w.zh),
      sentences: []
    };
    lessons.push(lesson);
    secLessons.push(lesson);
    chunk.forEach((w) => { w._lesson = id; });
  });
  sections.push({ id: sec.id, level: "hsk1", title: sec.title, zh: sec.zh, lessons: secLessons });
});

const ordered = [];
lessons.forEach((l) => l.words.forEach((zh) => {
  const rec = records.find((r) => r.zh === zh);
  ordered.push(rec);
}));

const words = ordered.map((r) => {
  const w = {
    id: r.zh, level: "hsk1", lesson: r._lesson,
    zh: r.zh, py: r.py, ru: r.ru, pos: r.pos, cat: r.cat,
    ex: { zh: r.ex.zh, py: r.ex.py, ru: r.ex.ru }
  };
  if (r.note) w.note = r.note;
  const parts = normalizeParts(r.zh, r.parts);
  if (parts) w.parts = parts;
  return w;
});

/* Разбор знака принимаем только в строгом виде:
   односложное слово — «X + Y»; многосложное — «A = X + Y, B = Z + W» по всем иероглифам.
   Иначе поле отбрасывается: лучше без разбора, чем с ошибкой. */
function normalizeParts(zh, parts) {
  if (!parts) return "";
  const chars = Array.from(String(zh));
  const groups = String(parts).split(/[,;，；]/).map((s) => s.trim()).filter(Boolean);
  if (chars.length === 1) {
    const g = groups[0] || "";
    return /^[^=]+[+＋][^=]+$/.test(g) ? g : "";
  }
  const map = new Map();
  groups.forEach((g) => {
    const m = g.match(/^(\S)\s*=\s*(.+)$/);
    if (m) map.set(m[1], m[2].trim());
  });
  const complete = chars.every((c) => {
    const v = map.get(c);
    return v && /[+＋]/.test(v);
  });
  if (!complete) return "";
  return chars.map((c) => c + " = " + map.get(c)).join(", ");
}

// сохраняем уже написанные предложения, если файл пересобирается повторно
const prevPath = p("data/hsk1.json");
const prevSentences = new Map();
if (fs.existsSync(prevPath)) {
  try {
    const prev = JSON.parse(fs.readFileSync(prevPath, "utf8"));
    (prev.sections || []).forEach((sec) => (sec.lessons || []).forEach((l) => {
      if (Array.isArray(l.sentences) && l.sentences.length) prevSentences.set(l.id, l.sentences);
    }));
  } catch (e) { /* старый файл мог быть сидом */ }
}
sections.forEach((sec) => sec.lessons.forEach((l) => {
  const ids = new Set(l.words);
  const keep = (prevSentences.get(l.id) || []).filter((sn) =>
    (sn.toks || []).every((t) => Array.isArray(t) && t[0]));
  if (keep.length) l.sentences = keep;
  void ids;
}));

const data = {
  version: "hsk1-300",
  source: "HSK 1 — официальный экзаменационный силлабус (ноябрь 2025), 300 слов",
  allowlist: ["小明"],
  levels: [
    { id: "hsk1", n: 1, title: "HSK 1", zh: "一级", state: "ready", blurb: "300 слов: первые слова, быт, учёба, город" },
    { id: "hsk2", n: 2, title: "HSK 2", zh: "二级", state: "soon", blurb: "Откроется после HSK 1" }
  ],
  words,
  sections
};

fs.writeFileSync(prevPath, JSON.stringify(data, null, 2) + "\n", "utf8");

const sizes = lessons.map((l) => l.words.length);
console.log(`слов: ${words.length}, разделов: ${sections.length}, уроков: ${lessons.length}`);
console.log(`слов на урок: ${Math.min(...sizes)}–${Math.max(...sizes)}`);
sections.forEach((sec) => {
  console.log(`  ${sec.title} (${sec.zh}): уроков ${sec.lessons.length}, слов ${sec.lessons.reduce((a, l) => a + l.words.length, 0)}`);
});
const catCount = new Map();
words.forEach((w) => catCount.set(w.cat, (catCount.get(w.cat) || 0) + 1));
console.log("категории: " + [...catCount.entries()].sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c} ${n}`).join(", "));
