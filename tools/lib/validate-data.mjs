/* Проверки качества данных HSK. Используется и сборкой, и CLI. */

const PINYIN_RE = /^[a-züāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜêÜ\s]+$/i;
const EX_PY_RE = /^[a-züāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜêÜ\s.,!?;:…'’"“”()\-]+$/i;
const END_RE = /^[。！？!?]$/;
const TONE_MARKS = "āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ";

function sz(x) { return Array.from(String(x || "")).length; }

export function validateData(data) {
  const errors = [];
  const warnings = [];
  const stats = {};

  if (!data || typeof data !== "object") {
    return { errors: ["данные не читаются как объект"], warnings, stats };
  }

  const levels = Array.isArray(data.levels) ? data.levels : [];
  const words = Array.isArray(data.words) ? data.words : [];
  const sections = Array.isArray(data.sections) ? data.sections : [];
  const allow = new Set(Array.isArray(data.allowlist) ? data.allowlist : []);

  if (!levels.length) errors.push("нет ни одного уровня (levels)");
  if (!words.length) errors.push("нет ни одного слова (words)");
  if (!sections.length) errors.push("нет ни одного раздела (sections)");

  const levelIds = new Set();
  levels.forEach((l, i) => {
    if (!l || !l.id) { errors.push(`levels[${i}]: нет id`); return; }
    if (levelIds.has(l.id)) errors.push(`levels[${i}]: повтор id ${l.id}`);
    levelIds.add(l.id);
    if (!l.title) errors.push(`levels[${i}] (${l.id}): нет title`);
    if (!["ready", "soon"].includes(l.state)) errors.push(`levels[${i}] (${l.id}): state=${l.state}`);
  });
  if (!levels.some((l) => l.state === "ready")) errors.push("нет ни одного готового уровня (state: ready)");

  const wordIds = new Set();
  const chars = new Set();
  const byLesson = new Map();
  let toneLess = 0;

  words.forEach((w, i) => {
    const at = `words[${i}]`;
    if (!w || !w.id) { errors.push(`${at}: нет id`); return; }
    if (wordIds.has(w.id)) errors.push(`${at}: повтор id ${w.id}`);
    wordIds.add(w.id);
    if (w.id !== w.zh) errors.push(`${at} (${w.id}): id должен совпадать с иероглифом (${w.zh})`);
    if (!w.zh) errors.push(`${at} (${w.id}): нет zh`);
    if (!w.ru) errors.push(`${at} (${w.id}): нет ru`);
    if (!w.cat) errors.push(`${at} (${w.id}): нет cat`);
    if (!w.pos) warnings.push(`${at} (${w.id}): нет pos`);
    if (w.level && !levelIds.has(w.level)) errors.push(`${at} (${w.id}): неизвестный level ${w.level}`);
    if (!w.level) errors.push(`${at} (${w.id}): нет level`);

    if (!w.py) errors.push(`${at} (${w.id}): нет py`);
    else {
      if (/\d/.test(w.py)) errors.push(`${at} (${w.id}): цифры в пиньине «${w.py}»`);
      if (!PINYIN_RE.test(w.py)) errors.push(`${at} (${w.id}): недопустимые символы в пиньине «${w.py}»`);
      const syls = w.py.trim().split(/\s+/).filter(Boolean);
      const marks = Array.from(w.py).filter((c) => TONE_MARKS.includes(c)).length;
      if (!marks) toneLess++;
      const erhua = Array.from(w.zh).includes("儿");
      if (syls.length !== sz(w.zh) && !erhua) {
        errors.push(`${at} (${w.id}): слогов ${syls.length}, иероглифов ${sz(w.zh)} — «${w.py}»`);
      }
    }

    if (!w.ex || !w.ex.zh || !w.ex.py || !w.ex.ru) {
      errors.push(`${at} (${w.id}): нет примера (ex.zh/ex.py/ex.ru)`);
    } else {
      if (w.zh && !w.ex.zh.includes(w.zh)) errors.push(`${at} (${w.id}): пример не содержит само слово`);
      if (!EX_PY_RE.test(w.ex.py)) warnings.push(`${at} (${w.id}): странные символы в пиньине примера «${w.ex.py}»`);
      Array.from(w.ex.zh).forEach((c) => { if (/[\u4e00-\u9fff]/.test(c)) chars.add(c); });
    }

    if (w.lesson) {
      if (!byLesson.has(w.lesson)) byLesson.set(w.lesson, []);
      byLesson.get(w.lesson).push(w.id);
    }
    Array.from(w.zh || "").forEach((c) => chars.add(c));
  });

  const lessonIds = new Set();
  const lessonWords = new Map();
  let sentenceCount = 0;

  sections.forEach((sec, si) => {
    if (!sec || !sec.id) { errors.push(`sections[${si}]: нет id`); return; }
    if (!sec.level || !levelIds.has(sec.level)) errors.push(`sections[${si}] (${sec.id}): нет корректного level`);
    if (!sec.title) errors.push(`sections[${si}] (${sec.id}): нет title`);
    const lessons = Array.isArray(sec.lessons) ? sec.lessons : [];
    if (!lessons.length) errors.push(`sections[${si}] (${sec.id}): нет уроков`);

    lessons.forEach((l, li) => {
      const at = `sections[${si}].lessons[${li}]`;
      if (!l || !l.id) { errors.push(`${at}: нет id`); return; }
      if (lessonIds.has(l.id)) errors.push(`${at}: повтор id ${l.id}`);
      lessonIds.add(l.id);
      if (!l.title) errors.push(`${at} (${l.id}): нет title`);
      if (!Number.isInteger(l.n)) errors.push(`${at} (${l.id}): n должно быть числом`);
      const ids = Array.isArray(l.words) ? l.words : [];
      if (!ids.length) errors.push(`${at} (${l.id}): нет слов`);
      if (ids.length > 14) warnings.push(`${at} (${l.id}): ${ids.length} слов — многовато для урока`);
      ids.forEach((id) => {
        if (!wordIds.has(id)) errors.push(`${at} (${l.id}): слово «${id}» не найдено в words`);
      });
      lessonWords.set(l.id, new Set(ids));
      const seen = new Set();
      const dup = ids.filter((id) => (seen.has(id) ? true : (seen.add(id), false)));
      if (dup.length) errors.push(`${at} (${l.id}): дубликаты слов ${dup.join(", ")}`);

      const sents = Array.isArray(l.sentences) ? l.sentences : [];
      sents.forEach((sn, sni) => {
        const sat = `${at} sentences[${sni}]`;
        sentenceCount++;
        if (!sn || !sn.id) { errors.push(`${sat}: нет id`); return; }
        if (!sn.ru) errors.push(`${sat} (${sn.id}): нет перевода`);
        if (!END_RE.test(String(sn.end || ""))) errors.push(`${sat} (${sn.id}): конец должен быть 。！？`);
        const toks = Array.isArray(sn.toks) ? sn.toks : [];
        if (toks.length < 2) errors.push(`${sat} (${sn.id}): нужно минимум 2 токена`);
        toks.forEach((t, ti) => {
          const zh = Array.isArray(t) ? t[0] : null;
          const py = Array.isArray(t) ? t[1] : null;
          if (!zh || !py) { errors.push(`${sat} (${sn.id}) toks[${ti}]: нужен [иероглиф, пиньинь]`); return; }
          Array.from(zh).forEach((c) => {
            if (/[\u4e00-\u9fff]/.test(c) && !chars.has(c) && !allow.has(zh)) {
              errors.push(`${sat} (${sn.id}): «${zh}» использует иероглиф ${c} вне уровня (добавь в allowlist, если это имя)`);
            }
          });
        });
        if (toks.length && toks.every((t) => Array.isArray(t) && t[0])) {
          const inLesson = toks.filter((t) => lessonWords.get(l.id).has(t[0])).length;
          if (!inLesson) warnings.push(`${sat} (${sn.id}): ни одного слова из урока — cloze не построится`);
        }
      });

      if (sents.length >= 1 && ids.length >= 4) {
        const hasCloze = sents.some((sn) => (sn.toks || []).some((t) => ids.includes(t[0])));
        if (!hasCloze) warnings.push(`${at} (${l.id}): из предложений не выйдет cloze`);
      }
    });
  });

  for (const [lessonId, ids] of byLesson.entries()) {
    if (!lessonIds.has(lessonId)) errors.push(`слово ссылается на несуществующий урок ${lessonId}`);
    const set = new Set(ids);
    if (set.size !== ids.length) warnings.push(`урок ${lessonId}: слово назначено дважды`);
  }

  words.forEach((w) => {
    if (w && w.lesson && lessonIds.has(w.lesson)) {
      const inLesson = lessonWords.get(w.lesson);
      if (inLesson && !inLesson.has(w.id)) errors.push(`words «${w.id}»: lesson=${w.lesson}, но слова нет в списке урока`);
    }
    if (w && w.level && levels.some((l) => l.id === w.level && l.state === "ready")) {
      if (!w.lesson) warnings.push(`words «${w.id}»: не распределено по урокам`);
    }
  });

  const sizes = [...lessonWords.values()].map((s) => s.size);
  stats.levels = levels.length;
  stats.sections = sections.length;
  stats.lessons = lessonIds.size;
  stats.words = wordIds.size;
  stats.sentences = sentenceCount;
  stats.lessonMin = sizes.length ? Math.min(...sizes) : 0;
  stats.lessonMax = sizes.length ? Math.max(...sizes) : 0;
  stats.toneLess = toneLess;

  return { errors, warnings, stats };
}

/* Защита от преждевременного закрытия </script> внутри JSON. */
export function checkEmbeddedSafety(rawJson) {
  const bad = [];
  if (/<\/script/i.test(rawJson)) bad.push("в данных есть </script>");
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(rawJson)) bad.push("в данных есть управляющие символы");
  return bad;
}
