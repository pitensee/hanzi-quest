/* Дымовой прогон интерфейса без браузера: React и DOM заменены заглушками.
   Рендерит каждый экран по одному разу и падает, если компонент бросает исключение. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const data = JSON.parse(read("data/hsk1.json"));

// ---- минимальный React
const FRAGMENT = Symbol("fragment");
function createElement(type, props, ...children) {
  return { type, props: props || {}, children: children.flat(4) };
}
let hookSlot = 0;
const React = {
  Fragment: FRAGMENT,
  createElement,
  useState(init) {
    hookSlot++;
    return [typeof init === "function" ? init() : init, function () { }];
  },
  useRef(init) { hookSlot++; return { current: init === undefined ? null : init }; },
  useEffect() { hookSlot++; },
  useLayoutEffect() { hookSlot++; },
  useMemo(fn) { hookSlot++; return fn(); },
  useCallback(fn) { hookSlot++; return fn; },
};

// ---- заглушки окружения
const storage = new Map();
const localStorageStub = {
  getItem: (k) => (storage.has(k) ? storage.get(k) : null),
  setItem: (k, v) => { storage.set(k, String(v)); },
  removeItem: (k) => { storage.delete(k); },
};
const windowStub = {
  __HQ_DATA__: data,
  location: { hash: "" },
  speechSynthesis: null,
  scrollTo() { },
  addEventListener() { },
  removeEventListener() { },
};
const documentStub = {
  getElementById: () => ({ textContent: JSON.stringify(data), focus() { }, select() { }, click() { } }),
  documentElement: { setAttribute() { }, removeAttribute() { } },
  createElement: () => ({ style: {}, setAttribute() { }, appendChild() { } }),
};
const navigatorStub = { clipboard: { writeText: () => Promise.resolve() } };
let captured = null;
const ReactDOMStub = { createRoot: () => ({ render: (el) => { captured = el; } }) };

// ---- заглушка синтеза речи
const spoken = [];
function UttStub(text) {
  this.text = text;
  this.lang = "";
  this.rate = 1;
  this.pitch = 1;
  this.voice = null;
}
windowStub.speechSynthesis = {
  getVoices: () => [
    { name: "Microsoft Xiaoxiao Online (Natural) - Chinese (Mainland)", lang: "zh-CN", localService: false },
    { name: "Google 普通话（中国大陆）", lang: "zh-CN", localService: false },
    { name: "Microsoft Irina - Russian (Russia)", lang: "ru-RU", localService: true }
  ],
  speak(u) { spoken.push(u); if (u.onstart) u.onstart(); if (u.onend) u.onend(); },
  cancel() { },
  addEventListener() { }
};

const src = [read("src/icons.js"), read("src/refdata.js"), read("src/audio.js"), read("src/vm.js"), read("src/ui.js")].join("\n\n");
const factory = new Function(
  "React", "ReactDOM", "window", "document", "localStorage", "navigator", "console", "SpeechSynthesisUtterance",
  src + "\nreturn { App, VM, CAT, PathScreen, Grimoire, Academy, ChallengesScreen, ProfileScreen, LearnCards, Runner, LessonFlow, ChoiceView, MatchView, BuildView, Feedback, ResultView, TonesPanel, RadicalsPanel, StructurePanel, StrokesPanel, GrammarPanel, WORDS, WORD_BY_ID, LESSON_BY_ID, AUDIO, SpeakBtn };"
);
const UI = factory(React, ReactDOMStub, windowStub, documentStub, localStorageStub, navigatorStub, console, UttStub);

// ---- рекурсивный рендер в заглушку
const problems = [];
let rendered = 0;
function render(el, path) {
  if (el === null || el === undefined || typeof el === "boolean") return;
  if (Array.isArray(el)) { el.forEach((e, i) => render(e, `${path}[${i}]`)); return; }
  if (typeof el !== "object") return;
  if (typeof el.type === "function") {
    hookSlot = 0;
    let out;
    try { out = el.type({ ...el.props, children: el.children }); }
    catch (e) { problems.push(`${el.type.name || "аноним"} <${path}>: ${e.message}`); return; }
    render(out, `${path}>${el.type.name || "?"}`);
    rendered++;
    return;
  }
  el.children.forEach((c, i) => render(c, `${path}/${String(el.type)}[${i}]`));
}

const vm = UI.VM;
const levelId = vm.firstReadyLevel();
const lessons = vm.lessonsOfLevel[levelId];
const lesson = lessons[0];
const h2lesson = vm.lessonsOfLevel.hsk2[0];

const fresh = vm.freshState();
const today = vm.dayKey();
const learned = JSON.parse(JSON.stringify(fresh));
vm.words.forEach((w) => {
  learned.words[w.id] = {
    status: "learning", ok: 2, bad: 1, saved: true, seen: true, manual: null,
    sk: { tr: { ok: 2, bad: 0, step: 2, last: today, due: today } }
  };
});
learned.lessons[lesson.id] = { done: true, best: 85, runs: 2 };
learned.xp = 240;
learned.stats.answers = 40;
learned.stats.correct = 33;
learned.days = { last: today, streak: 3, best: 5 };

const rv = vm.reviewSummary(learned);
const noop = () => { };

const screens = [
  ["App (путь, пустой прогресс)", () => UI.App()],
  ["Путь (с прогрессом)", () => UI.PathScreen({ s: learned, startLesson: noop, toast: noop, rv, startReview: noop, levelId, setLevelId: noop })],
  ["Путь (HSK 2)", () => UI.PathScreen({ s: learned, startLesson: noop, toast: noop, rv, startReview: noop, levelId: "hsk2", setLevelId: noop })],
  ["Гримуар", () => UI.Grimoire({ s: learned, setWord: noop })],
  ["Гримуар (пустой поиск)", () => UI.Grimoire({ s: fresh, setWord: noop })],
  ["Академия (список)", () => UI.Academy({ s: learned, sec: null, setSec: noop, openSection: noop })],
  ["Академия: тоны", () => UI.Academy({ s: learned, sec: "tones", setSec: noop, openSection: noop })],
  ["Академия: ключи", () => UI.Academy({ s: learned, sec: "radicals", setSec: noop, openSection: noop })],
  ["Академия: структура", () => UI.Academy({ s: learned, sec: "structure", setSec: noop, openSection: noop })],
  ["Академия: черты", () => UI.Academy({ s: learned, sec: "strokes", setSec: noop, openSection: noop })],
  ["Академия: грамматика", () => UI.Academy({ s: learned, sec: "grammar", setSec: noop, openSection: noop })],
  ["Испытания", () => UI.ChallengesScreen({ s: learned, rv, startChallenge: noop, goPath: noop })],
  ["Профиль", () => UI.ProfileScreen({ s: learned, theme: "system", setTheme: noop, storageOk: true, onImport: noop, onReset: noop })],
  ["Профиль (без хранилища)", () => UI.ProfileScreen({ s: fresh, theme: "dark", setTheme: noop, storageOk: false, onImport: noop, onReset: noop })]
];

// вопросы всех типов
const qs = vm.lessonQuestions(lesson.id);
const kinds = {};
qs.forEach((q) => { if (!kinds[q.kind]) kinds[q.kind] = q; });
const cloze = qs.filter((q) => q.cloze)[0];
if (kinds.choice) screens.push(["Задание: выбор", () => UI.ChoiceView({ q: kinds.choice, onResult: noop })]);
if (kinds.match) screens.push(["Задание: сопоставление", () => UI.MatchView({ q: kinds.match, onResult: noop })]);
if (kinds.build) screens.push(["Задание: сборка", () => UI.BuildView({ q: kinds.build, onResult: noop })]);
if (cloze) screens.push(["Задание: пропуск", () => UI.ChoiceView({ q: cloze, onResult: noop })]);
if (kinds.choice) screens.push(["Обратная связь (ошибка)", () => UI.Feedback({ q: kinds.choice, ok: false, extra: null, last: false, onNext: noop })]);
if (kinds.build) screens.push(["Обратная связь (сборка)", () => UI.Feedback({ q: kinds.build, ok: false, extra: null, last: true, onNext: noop })]);

// задания на слух
const listenQs = vm.lessonQuestions(lesson.id, { audio: true }).filter((q) => q.audio);
if (listenQs[0]) screens.push(["Задание: на слух", () => UI.ChoiceView({ q: listenQs[0], onResult: noop })]);
const lzQ = listenQs.filter((q) => q.id.indexOf("lz-") === 0)[0];
if (lzQ) screens.push(["Задание: иероглифы на слух", () => UI.ChoiceView({ q: lzQ, onResult: noop })]);
const toneQ = listenQs.filter((q) => q.layout === "tones")[0];
if (toneQ) screens.push(["Задание: тон на слух", () => UI.ChoiceView({ q: toneQ, onResult: noop })]);
const listenBuild = vm.challengeQuestions("listen", learned).filter((q) => q.kind === "build")[0];
if (listenBuild) screens.push(["Задание: предложение на слух", () => UI.BuildView({ q: listenBuild, onResult: noop })]);

screens.push(["Знакомство со словами", () => UI.LearnCards({ ids: lesson.words, onDone: noop, onExit: noop })]);
screens.push(["Прогон урока со звуком", () => UI.Runner({
  title: "Урок", questions: vm.lessonQuestions(lesson.id, { audio: true }), mode: "lesson",
  onCommit: noop, onComplete: () => 0, onExit: noop, onAgain: noop
})]);
screens.push(["Прогон урока", () => UI.Runner({
  title: "Урок", questions: qs, mode: "lesson", onCommit: noop,
  onComplete: () => 0, onExit: noop, onAgain: noop
})]);
screens.push(["Итог урока", () => UI.ResultView({
  r: { mode: "lesson", total: 10, firstOk: 9, correct: 10, answered: 10, wrongIds: [lesson.words[0]], wrongTasks: [], best: 4, xp: 90, wrongCount: 1, perfect: false, bonus: 20 },
  title: "Урок", blitz: false, onExit: noop, onAgain: noop
})]);
screens.push(["Итог блица", () => UI.ResultView({
  r: { mode: "blitz", total: 12, firstOk: 9, correct: 9, answered: 12, wrongIds: [], wrongTasks: [], best: 3, xp: 0, wrongCount: 3, perfect: false, bonus: 0 },
  title: "Блиц", blitz: true, onExit: noop
})]);
screens.push(["Поток урока", () => UI.LessonFlow({ lessonId: lesson.id, state: learned, onCommit: noop, onComplete: () => 0, onExit: noop })]);
screens.push(["Знакомство HSK 2", () => UI.LearnCards({ ids: h2lesson.words, onDone: noop, onExit: noop })]);
screens.push(["Поток урока HSK 2", () => UI.LessonFlow({ lessonId: h2lesson.id, state: learned, onCommit: noop, onComplete: () => 0, onExit: noop })]);

screens.forEach(([name, fn]) => {
  const before = problems.length;
  try { render(fn(), name); }
  catch (e) { problems.push(`${name}: ${e.message}`); }
  if (problems.length > before) console.error(`  ✗ ${name}`);
  else console.log(`  ✓ ${name}`);
});

// ---- аудио: только китайский текст доходит до синтеза
function check(cond, msg) { if (!cond) problems.push(msg); }
check(UI.AUDIO.available(), "аудио: при заглушке голосов движок доступен");
check(UI.AUDIO.voices().length === 2, "аудио: отфильтрованы не-китайские голоса");
const beforeSay = spoken.length;
check(UI.AUDIO.speak(null, "你好") === true, "аудио: слово уходит в синтез");
check(spoken.length === beforeSay + 1, "аудио: вызов дошёл до speechSynthesis");
check(spoken[beforeSay].text === "你好", "аудио: в синтез уходит иероглиф");
check(spoken[beforeSay].lang === "zh-CN", "аудио: язык zh-CN");
check(UI.AUDIO.speak(null, "nǐ hǎo") === false, "аудио: пиньинь не озвучивается");
check(spoken.length === beforeSay + 1, "аудио: пиньинь не дошёл до синтеза");

console.log(`\nэкранов отрисовано: ${screens.length}, компонентов в дереве: ${rendered}`);
if (problems.length) {
  problems.slice(0, 20).forEach((p) => console.error("  ✗ " + p));
  process.exit(1);
}
console.log("интерфейс собирается без исключений");
