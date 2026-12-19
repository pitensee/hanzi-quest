/* Вливание предложений уроков HSK 2 из data/batches2/sentences-*.json. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const p = (rel) => path.join(ROOT, rel);
const read = (rel) => fs.readFileSync(p(rel), "utf8");

const data = JSON.parse(read("data/hsk1.json"));
const allowed = new Set(Array.from(read("data/hsk2-allowed-chars.txt").trim()));
const wordSet = new Set((data.words || []).map((w) => w.id));
const allowWords = new Set(data.allowlist || []);
const byLesson = new Map();

fs.readdirSync(p("data/batches2")).filter((f) => /^sentences-\d+\.json$/.test(f)).sort().forEach((f) => {
  const obj = JSON.parse(fs.readFileSync(p("data/batches2/" + f), "utf8"));
  Object.keys(obj).forEach((id) => {
    if (byLesson.has(id)) throw new Error(`урок ${id} встречается дважды`);
    byLesson.set(id, obj[id]);
  });
});

const problems = [];
let applied = 0;

data.sections.filter((s) => s.level === "hsk2").forEach((sec) => {
  sec.lessons.forEach((lesson) => {
    const sents = byLesson.get(lesson.id);
    if (!sents) { problems.push(`нет предложений для ${lesson.id}`); return; }
    if (!Array.isArray(sents) || sents.length !== 3) {
      problems.push(`${lesson.id}: нужно ровно 3 предложения`);
      return;
    }
    sents.forEach((sn, i) => {
      const at = `${lesson.id}[${i}]`;
      if (!sn || !sn.ru) { problems.push(`${at}: нет перевода`); return; }
      if (!["。", "！", "？"].includes(sn.end)) { problems.push(`${at}: конец «${sn.end}»`); return; }
      if (!Array.isArray(sn.toks) || sn.toks.length < 3 || sn.toks.length > 6) {
        problems.push(`${at}: токенов ${sn.toks ? sn.toks.length : 0}, нужно 3–6`);
        return;
      }
      const bad = [];
      sn.toks.forEach((t) => {
        if (!Array.isArray(t) || !t[0] || !t[1]) { problems.push(`${at}: плохой токен`); return; }
        if (!wordSet.has(t[0]) && !allowWords.has(t[0])) {
          problems.push(`${at}: токен «${t[0]}» — не слово HSK 1/2`);
        }
        const charsN = Array.from(t[0]).length;
        const sylsN = String(t[1]).trim().split(/\s+/).filter(Boolean).length;
        if (!(sylsN === charsN || (t[0].includes("儿") && sylsN === charsN - 1))) {
          problems.push(`${at}: в «${t[0]}» слогов ${sylsN}, иероглифов ${charsN}`);
        }
        Array.from(t[0]).forEach((c) => {
          if (/[\u4e00-\u9fff]/.test(c) && !allowed.has(c)) bad.push(c);
        });
      });
      if (bad.length) problems.push(`${at}: иероглифы вне уровня: ${bad.join(" ")}`);
      const inLesson = sn.toks.filter((t) => lesson.words.includes(t[0])).length;
      if (inLesson < 2) problems.push(`${at}: слов урока ${inLesson}, нужно 2`);
    });
    lesson.sentences = sents.map((sn, i) => ({ ...sn, id: "s-" + lesson.id + "-" + (i + 1) }));
    applied++;
  });
});

if (problems.length) {
  problems.slice(0, 30).forEach((x) => console.error("  ✗ " + x));
  console.error(`проблем: ${problems.length}`);
  process.exit(1);
}

fs.writeFileSync(p("data/hsk1.json"), JSON.stringify(data, null, 2) + "\n", "utf8");
console.log(`HSK 2: предложения влиты в ${applied} уроков (${applied * 3} предложений)`);
