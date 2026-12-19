/* Сборка HSK 2 в data/hsk1.json: слова, уроки, разделы, уровень.
   HSK 1 не трогается; повторный запуск заменяет только уровень hsk2. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const p = (rel) => path.join(ROOT, rel);
const read = (rel) => fs.readFileSync(p(rel), "utf8");

const LESSON_MAX = 12;

const SECTIONS = [
  { id: "hsk2-s1", title: "Люди и тело", zh: "人物", cats: ["Семья и люди", "Здоровье и тело", "Приветствия и вежливость"] },
  { id: "hsk2-s2", title: "Дом и еда", zh: "生活", cats: ["Дом и вещи", "Еда и напитки", "Числа и количество", "Общие понятия"] },
  { id: "hsk2-s3", title: "Время и учёба", zh: "学习", cats: ["Время и даты", "Учёба и работа"] },
  { id: "hsk2-s4", title: "Город и дорога", zh: "城市", cats: ["Город и транспорт", "Места и направления"] },
  { id: "hsk2-s5", title: "Действия и спорт", zh: "动作", cats: ["Действия", "Спорт и досуг"] },
  { id: "hsk2-s6", title: "Признаки и связи", zh: "功能", cats: ["Прилагательные", "Погода и природа", "Местоимения и вопросы", "Служебные слова"] }
];

const data = JSON.parse(read("data/hsk1.json"));
const plan = JSON.parse(read("data/batches2/plan.json"));

const records = [];
fs.readdirSync(p("data/batches2")).filter((f) => /^batch-\d+\.json$/.test(f)).sort().forEach((f) => {
  JSON.parse(read("data/batches2/" + f)).forEach((r) => records.push(r));
});

const byZh = new Map(records.map((r) => [r.zh, r]));
const problems = [];
plan.words.forEach((w) => { if (!byZh.has(w.zh)) problems.push(`нет записи для ${w.zh}`); });
if (records.length !== plan.words.length) problems.push(`записей ${records.length}, ожидалось ${plan.words.length}`);

const covered = new Set(SECTIONS.flatMap((s) => s.cats));
plan.words.forEach((w) => { if (!covered.has(w.cat)) problems.push(`${w.zh}: категория «${w.cat}» не попала в разделы`); });
if (problems.length) {
  problems.forEach((x) => console.error("  ✗ " + x));
  process.exit(1);
}

const byCat = new Map();
plan.words.forEach((w) => {
  const arr = byCat.get(w.cat) || [];
  arr.push(w);
  byCat.set(w.cat, arr);
});

function balancedChunks(list) {
  if (list.length <= LESSON_MAX) return [list];
  const k = Math.ceil(list.length / LESSON_MAX);
  const size = Math.ceil(list.length / k);
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

const oldSections = (data.sections || []).filter((s) => s.level !== "hsk2");
const oldLessons = new Map();
(data.sections || []).forEach((s) => (s.lessons || []).forEach((l) => oldLessons.set(l.id, l)));

const sections = oldSections.slice();
let num = 0;

SECTIONS.forEach((sec) => {
  const pool = [];
  sec.cats.forEach((c) => (byCat.get(c) || []).forEach((w) => pool.push(w)));
  const chunks = balancedChunks(pool);
  const titles = new Map();
  chunks.forEach((chunk) => {
    const cats = [];
    chunk.forEach((w) => { if (!cats.includes(w.cat)) cats.push(w.cat); });
    const base = cats.length === 1 ? cats[0] : cats.slice(0, 2).join(" · ");
    titles.set(base, (titles.get(base) || 0) + 1);
  });
  const seen = new Map();
  const secLessons = [];
  chunks.forEach((chunk) => {
    num++;
    const id = "hsk2-l" + String(num).padStart(2, "0");
    const cats = [];
    chunk.forEach((w) => { if (!cats.includes(w.cat)) cats.push(w.cat); });
    const base = cats.length === 1 ? cats[0] : cats.slice(0, 2).join(" · ");
    let title = base;
    if (titles.get(base) > 1) {
      const k = (seen.get(base) || 0) + 1;
      seen.set(base, k);
      title = base + " · " + k;
    }
    const prev = oldLessons.get(id);
    secLessons.push({
      id, n: num, title, zh: sec.zh,
      words: chunk.map((w) => w.zh),
      sentences: prev && Array.isArray(prev.sentences) ? prev.sentences : []
    });
  });
  sections.push({ id: sec.id, level: "hsk2", title: sec.title, zh: sec.zh, lessons: secLessons });
});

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
  return complete ? chars.map((c) => c + " = " + map.get(c)).join(", ") : "";
}

const hsk2Words = [];
const lessonOf = new Map();
sections.filter((s) => s.level === "hsk2").forEach((s) => s.lessons.forEach((l) => l.words.forEach((zh) => lessonOf.set(zh, l.id))));

sections.filter((s) => s.level === "hsk2").forEach((s) => s.lessons.forEach((l) => l.words.forEach((zh) => {
  const r = byZh.get(zh);
  const w = {
    id: zh, level: "hsk2", lesson: lessonOf.get(zh),
    zh, py: r.py, ru: r.ru, pos: r.pos, cat: r.cat,
    ex: { zh: r.ex.zh, py: r.ex.py, ru: r.ex.ru }
  };
  if (r.note) w.note = r.note;
  const parts = normalizeParts(zh, r.parts);
  if (parts) w.parts = parts;
  hsk2Words.push(w);
})));

const hsk1Words = (data.words || []).filter((w) => w.level !== "hsk2");
const ids = new Set(hsk1Words.map((w) => w.id));
hsk2Words.forEach((w) => {
  if (ids.has(w.id)) problems.push(`дубликат id между уровнями: ${w.id}`);
  ids.add(w.id);
});
if (problems.length) {
  problems.forEach((x) => console.error("  ✗ " + x));
  process.exit(1);
}

const levels = (data.levels || []).map((l) => {
  if (l.id !== "hsk2") return l;
  return {
    id: "hsk2", n: 2, title: "HSK 2", zh: "二级", state: "ready",
    blurb: "197 слов: люди, город, учёба, спорт"
  };
});

const out = {
  version: "hsk1-300+hsk2-197",
  source: "HSK 1 — 300 слов и HSK 2 — 197 уникальных слов (200 записей силлабуса, ноябрь 2025)",
  allowlist: data.allowlist || ["小明"],
  levels,
  words: hsk1Words.concat(hsk2Words),
  sections
};

fs.writeFileSync(p("data/hsk1.json"), JSON.stringify(out, null, 2) + "\n", "utf8");

const hsk2Sections = sections.filter((s) => s.level === "hsk2");
const sizes = hsk2Sections.flatMap((s) => s.lessons.map((l) => l.words.length));
console.log(`HSK 2: слов ${hsk2Words.length}, разделов ${hsk2Sections.length}, уроков ${sizes.length}, слов на урок ${Math.min(...sizes)}–${Math.max(...sizes)}`);
hsk2Sections.forEach((s) => console.log(`  ${s.title}: уроков ${s.lessons.length}, слов ${s.lessons.reduce((a, l) => a + l.words.length, 0)}`));
console.log(`всего в данных: слов ${out.words.length}, уроков ${out.sections.reduce((a, s) => a + s.lessons.length, 0)}`);
