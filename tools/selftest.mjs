/* Самопроверка чистой логики: вырезает VM из src и гоняет сценарии в Node. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

const data = JSON.parse(read("data/hsk1.json"));
const vmSrc = read("src/refdata.js") + "\n" + read("src/vm.js");
const HQ = new Function(vmSrc + "\nreturn HQ;")();
const vm = HQ.buildVM(data);

let pass = 0;
const fails = [];
function ok(cond, msg) {
  if (cond) pass++;
  else fails.push(msg);
}
function eq(a, b, msg) {
  ok(a === b, `${msg} (получено ${JSON.stringify(a)}, ожидалось ${JSON.stringify(b)})`);
}

// ------------------------------------------------------------------ озвучка
const spoken = [];
function UttStub(text) {
  this.text = text;
  this.lang = "";
  this.rate = 1;
  this.pitch = 1;
  this.voice = null;
}
const synthStub = {
  getVoices: () => [
    { name: "Microsoft Xiaoxiao Online (Natural) - Chinese (Mainland)", lang: "zh-CN", localService: false },
    { name: "Google 普通话（中国大陆）", lang: "zh-CN", localService: false },
    { name: "Microsoft Irina - Russian (Russia)", lang: "ru-RU", localService: true }
  ],
  speak(u) { spoken.push(u); if (u.onstart) u.onstart(); if (u.onend) u.onend(); },
  cancel() { },
  addEventListener() { }
};
const storeMap = new Map();
const storeStub = {
  getItem: (k) => (storeMap.has(k) ? storeMap.get(k) : null),
  setItem: (k, v) => { storeMap.set(k, String(v)); },
  removeItem: (k) => { storeMap.delete(k); }
};
const AUDIO = new Function(
  "window", "localStorage", "SpeechSynthesisUtterance",
  read("src/audio.js") + "\nreturn AUDIO;"
)({ speechSynthesis: synthStub }, storeStub, UttStub);

ok(AUDIO.available(), "аудио: голоса найдены");
eq(AUDIO.voices().length, 2, "аудио: только китайские голоса");
ok(/xiaoxiao/i.test(AUDIO.voices()[0].name), "аудио: нейроголос впереди");
eq(AUDIO.get().rate, 0.85, "аудио: скорость по умолчанию");
const said0 = spoken.length;
ok(AUDIO.speak(null, "你好"), "аудио: слово озвучивается");
eq(spoken[said0].text, "你好", "аудио: текст без потерь");
eq(spoken[said0].lang, "zh-CN", "аудио: язык zh-CN");
eq(spoken[said0].rate, 0.85, "аудио: скорость применена");
ok(!AUDIO.speak(null, "nǐ hǎo"), "аудио: латиница не озвучивается");
eq(AUDIO.clean("你好，世界！nǐ hǎo"), "你好，世界！", "аудио: чистка текста");
AUDIO.set({ rate: 2 });
eq(AUDIO.get().rate, 1.2, "аудио: скорость ограничена");
AUDIO.set({ rate: 0.85 });
AUDIO.set({ on: false });
eq(AUDIO.available(), false, "аудио: выключено — недоступно");
ok(!AUDIO.speak(null, "你好"), "аудио: выключено — молчит");
AUDIO.set({ on: true });
AUDIO.set({ voice: "Google 普通话（中国大陆）" });
eq(AUDIO.status().voice, "Google 普通话（中国大陆）", "аудио: выбранный голос");
AUDIO.set({ voice: "" });
AUDIO.set({ rate: 0.7, auto: false });
AUDIO.load();
eq(AUDIO.get().rate, 0.7, "аудио: скорость переживает перезагрузку");
eq(AUDIO.get().auto, false, "аудио: автоплей переживает перезагрузку");
AUDIO.set({ rate: 0.85, auto: true });

// Голоса приходят асинхронно: до voiceschanged говорить нечем, после — можно.
let lateVoices = [];
const lateSynth = {
  getVoices: () => lateVoices,
  speak() { },
  cancel() { },
  addEventListener() { }
};
const lateStore = {
  getItem: () => null, setItem() { }, removeItem() { }
};
const AUDIO2 = new Function(
  "window", "localStorage", "SpeechSynthesisUtterance",
  read("src/audio.js") + "\nreturn AUDIO;"
)({ speechSynthesis: lateSynth }, lateStore, UttStub);
eq(AUDIO2.available(), false, "аудио: до загрузки голосов недоступно");
ok(!AUDIO2.speak(null, "你好"), "аудио: без голоса не говорит");
let changes = 0;
AUDIO2.on("change", () => { changes++; });
lateVoices = [{ name: "Microsoft Huihui Desktop", lang: "zh-CN", localService: true }];
lateSynth.onvoiceschanged();
ok(AUDIO2.available(), "аудио: после voiceschanged доступно");
ok(changes > 0, "аудио: подписчики получают change");

// ------------------------------------------------------------------ каталог
const levelId = vm.firstReadyLevel();
const levelLessons = vm.lessonsOfLevel[levelId] || [];
ok(vm.levels.length >= 1, "есть хотя бы один уровень");
ok(levelLessons.length >= 1, "у готового уровня есть уроки");
eq(vm.words.length, data.words.length, "каталог видит все слова");

const missingLesson = vm.words.filter((w) => !vm.lessonById[w.lesson]);
eq(missingLesson.length, 0, "у каждого слова есть существующий урок");

const emptyLessons = vm.lessons.filter((l) => l.words.length === 0);
eq(emptyLessons.length, 0, "нет уроков без слов");

vm.lessons.forEach((l) => {
  eq(vm.wordsOfLesson[l.id].length, l.words.length, `wordsOfLesson[${l.id}] совпадает с lesson.words`);
});

// ------------------------------------------------------------------ HSK 2
eq(vm.levelById.hsk2.state, "ready", "HSK 2 открыт");
eq(vm.lessonsOfLevel.hsk2.length, 19, "HSK 2: 19 уроков");
const hsk2Words = vm.words.filter((w) => w.level === "hsk2");
eq(hsk2Words.length, 197, "HSK 2: 197 слов");
hsk2Words.forEach((w) => {
  ok(!!w.lesson && !!vm.lessonById[w.lesson] && vm.lessonById[w.lesson].level === "hsk2",
    `${w.id}: урок уровня HSK 2`);
});
const h2 = vm.freshState();
ok(vm.lessonUnlocked(h2, "hsk2-l01"), "первый урок HSK 2 открыт");
eq(vm.nextLessonId(h2, "hsk2"), "hsk2-l01", "nextLessonId для HSK 2");
ok(!vm.levelComplete(h2, "hsk2"), "HSK 2 сначала не пройден");
const h2done = JSON.parse(JSON.stringify(h2));
vm.lessonsOfLevel.hsk2.forEach((l) => { h2done.lessons[l.id] = { done: true, best: 100, runs: 1 }; });
ok(vm.levelComplete(h2done, "hsk2"), "HSK 2 пройден, когда все уроки done");
ok(vm.buildAch().find((a) => a.id === "level2").test(h2done), "достижение «HSK 2 пройден»");
eq(vm.levelProgress(h2, "hsk2").total, 19, "levelProgress видит 19 уроков HSK 2");

// ------------------------------------------------------------------ задания
let minQs = 1e9, maxQs = 0;
vm.lessons.forEach((lesson) => {
  const qs = vm.lessonQuestions(lesson.id);
  minQs = Math.min(minQs, qs.length);
  maxQs = Math.max(maxQs, qs.length);
  ok(qs.length >= Math.min(8, lesson.words.length + lesson.sentences.length),
    `урок ${lesson.id}: заданий ${qs.length} мало для ${lesson.words.length} слов`);
  if (lesson.words.length >= 10) {
    ok(qs.length >= 14, `урок ${lesson.id}: ${qs.length} заданий при ${lesson.words.length} словах, ждали >= 14`);
  }
  const ids = new Set(qs.map((q) => q.id));
  eq(ids.size, qs.length, `урок ${lesson.id}: уникальные id заданий`);

  qs.forEach((q) => {
    if (q.kind === "choice") {
      ok(q.opts.length >= 2, `${q.id}: вариантов ${q.opts.length}`);
      ok(q.opts.some((o) => o.id === q.answer), `${q.id}: правильный ответ есть среди вариантов`);
      ok(q.opts.filter((o) => o.id === q.answer).length === 1, `${q.id}: правильный ответ ровно один раз`);
    } else if (q.kind === "match") {
      ok(q.left.length >= 4, `${q.id}: мало пар для сопоставления`);
      eq(q.left.length, q.right.length, `${q.id}: колонки одинаковой длины`);
    } else if (q.kind === "build") {
      ok(q.target.length >= 2, `${q.id}: в предложении ${q.target.length} токенов`);
      q.target.forEach((zh) => {
        ok(q.bank.some((b) => b.zh === zh), `${q.id}: токен «${zh}» есть в банке`);
      });
    } else {
      ok(false, `${q.id}: неизвестный тип ${q.kind}`);
    }
    (q.track || []).forEach((t) => {
      ok(!!vm.wordById[t.id], `${q.id}: track ссылается на слово ${t.id}`);
      ok(vm.SKILL_IDS.includes(t.skill), `${q.id}: неизвестный навык ${t.skill}`);
    });
  });

  const builds = qs.filter((q) => q.kind === "build").length;
  const clozes = qs.filter((q) => q.cloze).length;
  if (lesson.sentences.length) {
    ok(builds >= 1, `урок ${lesson.id}: нет заданий на сборку предложения`);
  }
});

// ------------------------------------------------------------------ задания на слух
eq(vm.SKILLS.length, 6, "навыков шесть");
ok(vm.SKILL_IDS.includes("lis"), "навык аудирования зарегистрирован");
let listenMin = 99, listenMax = 0;
vm.lessons.forEach((lesson) => {
  const aq = vm.lessonQuestions(lesson.id, { audio: true });
  const lis = aq.filter((q) => q.audio);
  listenMin = Math.min(listenMin, lis.length);
  listenMax = Math.max(listenMax, lis.length);
  ok(aq.length <= 22, `урок ${lesson.id}: не больше 22 заданий`);
  eq(new Set(aq.map((q) => q.id)).size, aq.length, `урок ${lesson.id}: уникальные id со звуком`);
  ok(lis.length >= 3, `урок ${lesson.id}: заданий на слух ${lis.length}, ждали >= 3`);
  eq(vm.lessonQuestions(lesson.id).filter((q) => q.audio).length, 0, `урок ${lesson.id}: без звука нет заданий на слух`);

  lis.forEach((q) => {
    ok(q.audio.text.length > 0, `${q.id}: есть текст для озвучки`);
    ok(q.audio.key.indexOf(":") > 0, `${q.id}: есть ключ озвучки`);
    ok((q.track || []).length > 0, `${q.id}: track не пуст`);
    (q.track || []).forEach((t) => eq(t.skill, "lis", `${q.id}: навык lis`));
    ok(!q.sub, `${q.id}: до ответа нет пиньиня`);
    if (q.id.indexOf("lr-") === 0 || q.id.indexOf("lz-") === 0) {
      ok(!q.big, `${q.id}: до ответа нет иероглифов`);
    }
    if (q.layout === "tones") {
      ok(vm.toneSafe(vm.wordById[q.words[0]]), `${q.id}: тон без sandhi`);
    }
  });
});
ok(listenMin >= 3 && listenMax <= 4, `на слух в уроке ${listenMin}–${listenMax} заданий`);
ok(!vm.toneSafe(vm.wordByZh["你好"]), "你好: sandhi, не годится для тона на слух");
ok(!vm.toneSafe(vm.wordByZh["不客气"]), "不客气: sandhi, не годится для тона на слух");
ok(vm.toneSafe(vm.wordByZh["谢谢"]), "谢谢: безопасно для тона на слух");

vm.words.forEach((w) => {
  const q = vm.questionForSkill(w.id, "lis");
  ok(!!q && !!q.audio, `навык lis: вопрос для ${w.id}`);
});

// ------------------------------------------------------------------ sanitize
const fresh = vm.freshState();
eq(vm.sanitize(fresh).xp, 0, "sanitize(fresh).xp");
eq(JSON.stringify(vm.sanitize(fresh)), JSON.stringify(fresh), "sanitize(fresh) = fresh");
const twice = vm.sanitize(vm.sanitize(fresh));
eq(JSON.stringify(twice), JSON.stringify(vm.sanitize(fresh)), "sanitize идемпотентен");
eq(vm.sanitize(null).v, vm.STATE_VERSION, "sanitize выдерживает пустой вход");
eq(vm.sanitize({ v: 2, xp: 5 }).stats.listenOk, 0, "старый прогресс без счётчика слуха");

// ------------------------------------------------------------------ миграция v2
const firstLesson = levelLessons[0];
const v2 = {
  v: 2,
  xp: 123,
  words: {
    ni: { status: "learning", ok: 4, bad: 1, saved: true, seen: true, manual: null,
      sk: { tr: { ok: 3, bad: 1, step: 2, last: "2026-01-01", due: "2026-01-05" } } },
    mama: { status: "new", ok: 1, bad: 0 }
  },
  lessons: { l1: { done: true, best: 77, runs: 2 } },
  stats: { answers: 10, correct: 8, lessons: 1, challenges: 0, toneOk: 0, perfect: 0 },
  days: { last: "2026-01-01", streak: 3, best: 5 },
  ach: { first: "2026-01-01" },
  activity: { "2026-01-01": 20 }
};
const mig = vm.sanitize(v2);
eq(mig.v, vm.STATE_VERSION, "миграция проставляет версию");
eq(mig.xp, 123, "миграция сохраняет XP");
eq(mig.words["你"] && mig.words["你"].ok, 4, "миграция переносит ni -> 你");
eq(mig.words["你"] && mig.words["你"].saved, true, "миграция переносит закладку");
eq(mig.words["你"] && mig.words["你"].sk.tr.step, 2, "миграция переносит шаг SRS");
eq(mig.words["妈妈"] && mig.words["妈妈"].ok, 1, "миграция переносит mama -> 妈妈");
eq(mig.lessons[firstLesson.id] && mig.lessons[firstLesson.id].done, true, "миграция переносит l1");
eq(mig.lessons[firstLesson.id] && mig.lessons[firstLesson.id].best, 77, "миграция переносит лучший результат");
eq(mig.days.streak, 3, "миграция переносит серию дней");
eq(mig.ach.first, "2026-01-01", "миграция переносит достижение");
eq(mig.activity["2026-01-01"], 20, "миграция переносит активность");

// ------------------------------------------------------------------ доступ к урокам
const s0 = vm.sanitize({ v: 3, xp: 0, words: {}, lessons: {}, stats: {} });
ok(vm.lessonUnlocked(s0, firstLesson.id), "первый урок открыт сразу");
if (levelLessons[1]) {
  ok(!vm.lessonUnlocked(s0, levelLessons[1].id), "второй урок закрыт до первого");
}
eq(vm.nextLessonId(s0, levelId), firstLesson.id, "nextLessonId возвращает первый урок");

function withDone(state, id) {
  const n = JSON.parse(JSON.stringify(state));
  n.lessons[id] = { done: true, best: 100, runs: 1 };
  return n;
}
const s1 = withDone(s0, firstLesson.id);
if (levelLessons[1]) {
  ok(vm.lessonUnlocked(s1, levelLessons[1].id), "после первого урока второй открыт");
  eq(vm.nextLessonId(s1, levelId), levelLessons[1].id, "nextLessonId сдвигается дальше");
}
eq(vm.levelProgress(s1, levelId).done, 1, "levelProgress считает пройденное");

// ------------------------------------------------------------------ SRS
const t = "2026-12-12";
const sk0 = { ok: 0, bad: 0, step: 0, last: "", due: "" };
const up = vm.srsUpdate(sk0, true, t);
eq(up.step, 1, "верный ответ повышает шаг");
eq(up.due, "2026-12-13", "верный ответ ставит повтор на завтра");
eq(up.last, t, "верный ответ запоминает дату");
const down = vm.srsUpdate(up, false, t);
eq(down.step, 0, "ошибка откатывает шаг");
ok(down.due > t, "ошибка всё равно назначает повтор");
eq(vm.srsUpdate(sk0, true, t).ok, 1, "счётчик верных растёт");

// ------------------------------------------------------------------ ответы
const after = vm.applyAnswer(fresh, {
  correct: true, xp: 10, first: true, tone: true, streak: 1,
  outcomes: [{ id: "你", skill: "tr", ok: true }]
});
eq(after.xp, 10, "applyAnswer начисляет XP");
eq(after.stats.answers, 1, "applyAnswer считает ответ");
eq(after.stats.toneOk, 1, "applyAnswer считает тональные ответы");
eq(after.words["你"].ok, 1, "applyAnswer пишет результат в слово");
eq(after.words["你"].sk.tr.step, 1, "applyAnswer двигает SRS");
eq(after.bestStreak, 1, "applyAnswer запоминает серию");

const heard = vm.applyAnswer(fresh, {
  correct: true, xp: 10, first: true, listen: true, streak: 1,
  outcomes: [{ id: "你", skill: "lis", ok: true }]
});
eq(heard.stats.listenOk, 1, "ответ на слух считается");
eq(heard.words["你"].sk.lis.step, 1, "навык lis двигается в SRS");
const heardBad = vm.applyAnswer(heard, {
  correct: false, xp: 0, first: true, listen: true, streak: 0,
  outcomes: [{ id: "你", skill: "lis", ok: false }]
});
eq(heardBad.stats.listenOk, 1, "ошибка на слух не прибавляет счётчик");
eq(heardBad.mistakeSk["你"][0], "lis", "ошибка на слух запоминает навык");

const wrong = vm.applyAnswer(after, {
  correct: false, xp: 0, first: true, streak: 0,
  outcomes: [{ id: "你", skill: "py", ok: false }]
});
eq(wrong.mistakes["你"], 1, "ошибка попадает в список ошибок");
eq(wrong.mistakeSk["你"][0], "py", "ошибка помнит навык");

// ------------------------------------------------------------------ повторение
const due = vm.freshState();
const today = vm.dayKey();
due.words["你"] = {
  status: "learning", ok: 1, bad: 0, saved: false, seen: true, manual: null,
  sk: { tr: { ok: 1, bad: 0, step: 1, last: today, due: today } }
};
const items = vm.dueItems(due, today);
ok(items.some((i) => i.id === "你"), "просроченное слово попадает в очередь");
const summary = vm.reviewSummary(due);
ok(summary.dueWords >= 1, "reviewSummary считает ожидающие слова");
eq(summary.learned, 1, "reviewSummary считает изученные слова");

// ------------------------------------------------------------------ испытания
const learned = vm.freshState();
vm.words.forEach((w) => {
  learned.words[w.id] = {
    status: "learning", ok: 1, bad: 0, saved: false, seen: true, manual: null,
    sk: { tr: { ok: 1, bad: 0, step: 1, last: today, due: today } }
  };
});
eq(vm.challengeQuestions("blitz", learned).length, 40, "блиц: 40 заданий");
ok(vm.challengeQuestions("tones", learned).length >= 1, "тоны: есть задания");
ok(vm.challengeQuestions("build", learned).length >= 1, "сборка: есть задания");
ok(vm.challengeQuestions("cloze", learned).length >= 1, "cloze: есть задания");
ok(vm.challengeQuestions("review", learned).length >= 1, "повторение: есть задания");
eq(vm.challengeQuestions("blitz", fresh).length, 0, "блиц на пустом прогрессе пуст");
eq(vm.challengeQuestions("due", fresh).length, 0, "due на пустом прогрессе пуст");
const listenCh = vm.challengeQuestions("listen", learned);
eq(listenCh.length, 8, "«На слух»: 8 заданий");
ok(listenCh.every((q) => !!q.audio), "«На слух»: у всех заданий есть звук");
ok(listenCh.some((q) => q.kind === "build"), "«На слух»: есть сборка предложения");
eq(vm.challengeQuestions("listen", fresh).length, 0, "«На слух» на пустом прогрессе пуст");
const few = vm.freshState();
["你", "我"].forEach((id) => {
  few.words[id] = {
    status: "learning", ok: 1, bad: 0, saved: false, seen: true, manual: null,
    sk: { tr: { ok: 1, bad: 0, step: 1, last: today, due: today } }
  };
});
const fewCh = vm.challengeQuestions("listen", few);
ok(fewCh.length >= 6 && fewCh.length <= 8, `«На слух» на двух словах: ${fewCh.length} заданий`);
ok(fewCh.every((q) => !!q.audio), "«На слух» на двух словах: у всех есть звук");

// ------------------------------------------------------------------ достижения
const ach = vm.buildAch();
ok(ach.length >= 9, `достижений ${ach.length}`);
eq(new Set(ach.map((a) => a.id)).size, ach.length, "id достижений уникальны");
ok(ach.every((a) => typeof a.test === "function"), "у каждого достижения есть test");
eq(ach.length, 16, "достижений 16");
const earAch = ach.filter((a) => a.id === "ears" || a.id === "ears50");
eq(earAch.length, 2, "два достижения за слух");
const s10 = vm.sanitize({ v: 3, stats: { listenOk: 10 } });
ok(ach.find((a) => a.id === "ears").test(s10), "«Слух» открывается на 10 ответах");
ok(!ach.find((a) => a.id === "ears50").test(s10), "«Тонкий слух» ещё закрыт");
ok(ach.find((a) => a.id === "ears50").test(vm.sanitize({ v: 3, stats: { listenOk: 50 } })), "«Тонкий слух» открывается на 50");

// ------------------------------------------------------------------ импорт/экспорт
const exported = vm.exportJson(mig);
const imported = vm.parseImport(exported);
ok(imported.ok, "экспорт читается импортом");
eq(imported.state.xp, 123, "импорт сохраняет XP");
const bad = vm.parseImport("не json");
eq(bad.ok, false, "битый импорт отклоняется");

// ------------------------------------------------------------------ итог
console.log(`каталог: слов ${vm.words.length}, уроков ${vm.lessons.length}, заданий на урок ${minQs}–${maxQs}`);
console.log(`проверок пройдено: ${pass}, провалено: ${fails.length}`);
if (fails.length) {
  fails.slice(0, 25).forEach((f) => console.error("  ✗ " + f));
  if (fails.length > 25) console.error(`  … и ещё ${fails.length - 25}`);
  process.exit(1);
}
console.log("логика в порядке");
