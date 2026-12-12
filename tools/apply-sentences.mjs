/* Вливает предложения уроков из data/batches/sentences.json в data/hsk1.json. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const p = (rel) => path.join(ROOT, rel);

const data = JSON.parse(fs.readFileSync(p("data/hsk1.json"), "utf8"));
const batchDir = p("data/batches");
const sentenceFiles = fs.readdirSync(batchDir).filter((f) => /^sentences-\d+\.json$/.test(f)).sort();
if (!sentenceFiles.length) {
  console.error("нет файлов data/batches/sentences-NN.json");
  process.exit(1);
}

const problems = [];
const src = {};
sentenceFiles.forEach((f) => {
  const part = JSON.parse(fs.readFileSync(path.join(batchDir, f), "utf8"));
  Object.keys(part).forEach((lessonId) => {
    if (src[lessonId]) problems.push(`урок ${lessonId} описан дважды (${f})`);
    src[lessonId] = part[lessonId];
  });
});

const chars = new Set();
data.words.forEach((w) => Array.from(w.zh).forEach((c) => chars.add(c)));
const allow = new Set(data.allowlist || []);
const wordByZh = new Map(data.words.map((w) => [w.zh, w]));

const lessons = new Map();
data.sections.forEach((sec) => sec.lessons.forEach((l) => lessons.set(l.id, l)));

const perLesson = new Map();

Object.keys(src).forEach((lessonId) => {
  const lesson = lessons.get(lessonId);
  if (!lesson) { problems.push(`неизвестный урок ${lessonId}`); return; }
  const list = src[lessonId];
  if (!Array.isArray(list) || list.length < 1) { problems.push(`${lessonId}: пустой список предложений`); return; }
  const lessonWords = new Set(lesson.words);
  const prepared = [];
  list.forEach((sn, i) => {
    const at = `${lessonId}[${i}]`;
    if (!sn.ru) { problems.push(`${at}: нет перевода`); return; }
    if (!/^[。！？]$/.test(String(sn.end || ""))) { problems.push(`${at}: конец должен быть 。！？`); return; }
    const toks = sn.toks || [];
    if (toks.length < 3) { problems.push(`${at}: нужно 3+ токена (иначе сборка слишком простая)`); return; }
    if (toks.length > 7) { problems.push(`${at}: ${toks.length} токенов — длинновато`); return; }
    let okTok = true;
    toks.forEach((t, ti) => {
      if (!Array.isArray(t) || !t[0] || !t[1]) { problems.push(`${at} toks[${ti}]: нужен [иероглиф, пиньинь]`); okTok = false; return; }
      Array.from(t[0]).forEach((c) => {
        if (/[\u4e00-\u9fff]/.test(c) && !chars.has(c) && !allow.has(t[0])) {
          problems.push(`${at}: «${t[0]}» использует иероглиф ${c} вне HSK 1`);
          okTok = false;
        }
      });
      if (/\d/.test(t[1])) { problems.push(`${at} toks[${ti}]: цифры в пиньине`); okTok = false; }
    });
    if (!okTok) return;
    const inLesson = toks.filter((t) => lessonWords.has(t[0])).length;
    if (!inLesson) { problems.push(`${at}: нет ни одного слова из урока — пропуск не построить`); return; }
    prepared.push({
      id: "s-" + lessonId + "-" + (i + 1),
      ru: sn.ru,
      end: sn.end,
      toks: toks.map((t) => [t[0], t[1]])
    });
  });
  if (prepared.length) {
    lesson.sentences = prepared;
    perLesson.set(lessonId, prepared.length);
  }
});

const missing = [...lessons.keys()].filter((id) => !perLesson.has(id));
if (missing.length) problems.push("без предложений остались: " + missing.join(", "));

if (problems.length) {
  console.error(`проблемы в предложениях (${problems.length}):`);
  problems.slice(0, 40).forEach((x) => console.error("  · " + x));
  if (problems.length > 40) console.error(`  … и ещё ${problems.length - 40}`);
  process.exit(1);
}

fs.writeFileSync(p("data/hsk1.json"), JSON.stringify(data, null, 2) + "\n", "utf8");
const total = [...perLesson.values()].reduce((a, b) => a + b, 0);
console.log(`предложений записано: ${total} в ${perLesson.size} уроках`);
console.log("по урокам: " + [...perLesson.entries()].map(([k, v]) => `${k}:${v}`).join(" "));
void wordByZh;
