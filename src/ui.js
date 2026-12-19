/* HANZI QUEST — интерфейс. Стиль тот же (React.createElement), но через короткий h(). */
/* global React, ReactDOM, HQ, ICONS */
var RH = React;
var useState = RH.useState, useEffect = RH.useEffect, useMemo = RH.useMemo;
var useRef = RH.useRef, useCallback = RH.useCallback;
var h = RH.createElement;
var Frag = RH.Fragment;

var VM = HQ.buildVM(window.__HQ_DATA__);
var CAT = VM.cat;
var WORDS = CAT.words;
var WORD_BY_ID = CAT.wordById;
var LESSON_BY_ID = CAT.lessonById;
var LEVELS = CAT.levels;
var ACH = VM.buildAch();

var XP_FIRST = VM.XP_FIRST, XP_RETRY = VM.XP_RETRY;
var XP_LESSON_BONUS = VM.XP_LESSON_BONUS, XP_PERFECT_BONUS = VM.XP_PERFECT_BONUS;
var XP_CHALLENGE_BONUS = VM.XP_CHALLENGE_BONUS, ACH_BONUS_XP = VM.ACH_BONUS_XP;
var REVIEW_LIMIT = VM.REVIEW_LIMIT;

// ------------------------------------------------------------------ озвучка
function useAudioOk() {
  var s = useState(function () { return AUDIO.available(); });
  var ok = s[0], setOk = s[1];
  useEffect(function () {
    return AUDIO.on("change", function () { setOk(AUDIO.available()); });
  }, []);
  return ok;
}

function SpeakBtn(props) {
  var audioOk = useAudioOk();
  var pS = useState(false), playing = pS[0], setPlaying = pS[1];
  var slow = !!props.slow;
  var label = props.label || "";
  if (!audioOk || !props.text) return null;
  function play() {
    setPlaying(true);
    var started = AUDIO.speak(props.audioKey || null, props.text, {
      slow: slow,
      onEnd: function () { setPlaying(false); }
    });
    if (!started) setPlaying(false);
  }
  return h("button", {
    type: "button",
    className: "speak" + (label ? " speak-label" : "") + (playing ? " on" : ""),
    title: slow ? "Прослушать медленно" : "Прослушать",
    "aria-label": (slow ? "Прослушать медленно: " : "Прослушать: ") + (props.hint || "слово"),
    onClick: play
  },
    h(Icon, { n: "speaker", size: props.size || 18 }),
    label && h("span", { className: "speak-tx" }, label));
}

function clozeText(q) {
  if (!q.cloze) return "";
  var w = WORD_BY_ID[q.answer];
  return q.cloze.parts[0] + (w ? w.zh : "") + q.cloze.parts[1];
}

function AudioPrompt(props) {
  var audioOk = useAudioOk();
  var pS = useState(false), playing = pS[0], setPlaying = pS[1];
  var said = useRef(false);

  function play(slow) {
    setPlaying(true);
    var ok = AUDIO.speak(props.audioKey || null, props.text, {
      slow: !!slow,
      onEnd: function () { setPlaying(false); }
    });
    if (!ok) setPlaying(false);
  }

  useEffect(function () {
    if (!audioOk || said.current) return;
    said.current = true;
    play(false);
  }, [audioOk]);

  if (!audioOk) {
    return h("div", { className: "listen off" },
      h("p", { className: "small muted" }, "Озвучка недоступна: нет китайского голоса."));
  }
  return h("div", { className: "listen" },
    h("button", {
      type: "button", className: "listen-big" + (playing ? " on" : ""),
      "aria-label": "Прослушать ещё раз",
      onClick: function () { play(false); }
    }, h(Icon, { n: "speaker", size: 32 })),
    h("div", { className: "listen-actions" },
      h("button", { type: "button", className: "btn btn-ghost btn-sm", onClick: function () { play(false); } }, "Ещё раз"),
      h("button", { type: "button", className: "btn btn-ghost btn-sm", onClick: function () { play(true); } }, "Медленно"),
      props.onHint && h("button", {
        type: "button", className: "btn btn-ghost btn-sm listen-hint",
        onClick: props.onHint
      }, "Не слышно?")));
}

function listenHint(q) {
  if (q.layout === "tones") {
    var t = Number(q.answer);
    return h("p", { className: "hint" },
      "Подсказка: ", h("b", { className: "t" + t }, VM.TONE_INFO[t].mark), " ", VM.toneName(t));
  }
  var w = WORD_BY_ID[q.answer];
  if (!w) return null;
  return h("p", { className: "hint" },
    "Подсказка: ", h(Hanzi, { size: "md" }, w.zh), " ", h(Pinyin, { py: w.py }));
}

// ------------------------------------------------------------------ хранилище
function isObj(o) { return o && typeof o === "object" && !Array.isArray(o); }

function storageProbe() {
  try {
    var k = "hq-probe";
    localStorage.setItem(k, "1");
    var ok = localStorage.getItem(k) === "1";
    localStorage.removeItem(k);
    return ok;
  } catch (e) { return false; }
}

function loadState() {
  try {
    var raw = localStorage.getItem(VM.STORE_KEY);
    if (raw) {
      var parsed = JSON.parse(raw);
      var old = isObj(parsed) && (parsed.v === void 0 || parsed.v < VM.STATE_VERSION);
      if (old && !localStorage.getItem(VM.BACKUP_KEY)) {
        try { localStorage.setItem(VM.BACKUP_KEY, raw); } catch (e) { }
      }
      return VM.sanitize(parsed);
    }
  } catch (e) { }
  return VM.freshState();
}

function saveState(s) {
  try { localStorage.setItem(VM.STORE_KEY, JSON.stringify(s)); return true; }
  catch (e) { return false; }
}

function readTheme() {
  try { return localStorage.getItem(VM.THEME_KEY) || "system"; }
  catch (e) { return "system"; }
}

// ------------------------------------------------------------------ атомы
function Icon(props) {
  return h("svg", {
    width: props.size || 20, height: props.size || 20, viewBox: "0 0 24 24",
    fill: "none", stroke: "currentColor", strokeWidth: props.sw || 1.8,
    strokeLinecap: "round", strokeLinejoin: "round",
    "aria-hidden": "true", focusable: "false"
  }, h("path", { d: ICONS[props.n] || "" }));
}

function Pinyin(props) {
  return h("span", { className: "py " + (props.className || "") },
    VM.sylsOf(props.py).map(function (s, i) {
      return h("span", { key: i, className: "t" + VM.parseSyl(s).tone }, s);
    }));
}

function Hanzi(props) {
  return h("span", {
    className: "zh zh-" + (props.size || "md") + " " + (props.className || ""),
    lang: "zh-Hans"
  }, props.children);
}

function Bar(props) {
  var pct = Math.max(0, Math.min(100, props.max ? props.value / props.max * 100 : 0));
  return h("div", {
    className: "bar bar-" + (props.tone || "ink"), role: "progressbar",
    "aria-valuenow": Math.round(pct), "aria-valuemin": 0, "aria-valuemax": 100,
    "aria-label": props.label
  }, h("i", { style: { width: pct + "%" } }));
}

function StatusPill(props) {
  var m = { new: ["Новое", "p-new"], learning: ["Учу", "p-learn"], known: ["Знаю", "p-known"] }[props.status]
    || ["Новое", "p-new"];
  return h("span", { className: "pill " + m[1] }, m[0]);
}

function Toasts(props) {
  return h("div", { className: "toasts", role: "status", "aria-live": "polite" },
    props.toasts.map(function (t) { return h("div", { key: t.id, className: "toast" }, t.msg); }));
}

function TopStats(props) {
  var lv = VM.levelInfo(props.s.xp);
  return h("div", { className: "topstats" },
    h("span", { className: "chip", title: "Серия дней" }, h(Icon, { n: "flame", size: 16 }), " ", VM.currentStreak(props.s)),
    h("span", { className: "chip", title: "Опыт" }, h(Icon, { n: "star", size: 16 }), " ", props.s.xp, " XP"),
    h("span", { className: "chip chip-lv" }, "Ур. ", lv.level));
}

function PageHead(props) {
  return h("header", { className: "page-head" },
    h("div", null,
      h("p", { className: "eyebrow" }, props.zh),
      h("h1", null, props.title),
      props.sub && h("p", { className: "muted lead" }, props.sub)),
    h("div", { className: "page-head-r" }, props.children, props.s && h(TopStats, { s: props.s })));
}

// ------------------------------------------------------------------ задания
function ChoiceView(props) {
  var q = props.q, onResult = props.onResult;
  var selState = useState(null), sel = selState[0], setSel = selState[1];
  var hintS = useState(false), hint = hintS[0], setHint = hintS[1];
  var done = sel !== null;
  var isOk = sel === q.answer;

  function choose(id) {
    if (done) return;
    setSel(id);
    onResult(id === q.answer, id);
  }

  var clozeAns = q.cloze && done ? WORD_BY_ID[q.answer] : null;
  var stage;
  if (q.cloze) {
    stage = h("div", { className: "ex-stage" },
      h("p", { className: "cloze zh", lang: "zh-Hans" },
        q.cloze.parts[0],
        h("span", { className: "gap" + (done ? (isOk ? " ok" : " bad") : "") }, clozeAns ? clozeAns.zh : "＿＿"),
        q.cloze.parts[1]),
      h("p", { className: "muted" }, q.cloze.ru));
  } else if (q.audio) {
    stage = h("div", { className: "ex-stage" },
      h(AudioPrompt, {
        text: q.audio.text, audioKey: q.audio.key,
        onHint: function () { setHint(true); }
      }),
      hint && listenHint(q),
      q.big && h("div", { className: "listen-word" }, h(Hanzi, { size: "lg" }, q.big)));
  } else if (q.bigRu) {
    stage = h("div", { className: "ex-stage" }, h("p", { className: "big-ru" }, q.bigRu));
  } else {
    stage = h("div", { className: "ex-stage" },
      h(Hanzi, { size: "xl" }, q.big),
      q.sub && h(Pinyin, { py: q.sub, className: "ex-sub" }),
      q.subRu && h("p", { className: "muted" }, q.subRu));
  }

  return h("div", { className: "ex" },
    h("p", { className: "ex-prompt" }, q.prompt),
    stage,
    h("div", {
      className: "opts" + (q.layout === "tones" ? " opts-tones" : ""),
      role: "group", "aria-label": "Варианты ответа"
    }, q.opts.map(function (o) {
      var cls = "opt";
      if (done) {
        if (o.id === q.answer) cls += " ok";
        else if (o.id === sel) cls += " bad";
        else cls += " dim";
      }
      var inner;
      if (o.pyLabel) inner = h(Pinyin, { py: o.label, className: "opt-py" });
      else if (o.tone) {
        inner = h("span", { className: "opt-tone" },
          h("b", { className: "t" + o.tone }, VM.TONE_INFO[o.tone].mark),
          h("span", null, o.label));
      } else {
        var isHan = /[\u4e00-\u9fff]/.test(o.label);
        inner = h("span", {
          className: isHan ? "zh opt-zh" : "opt-ru",
          lang: isHan ? "zh-Hans" : "ru"
        }, o.label);
      }
      return h("button", {
        key: o.id, type: "button", className: cls, disabled: done,
        onClick: function () { choose(o.id); }
      },
        inner,
        o.py && !o.pyLabel && !q.hideOptPy && h(Pinyin, { py: o.py, className: "opt-sub" }),
        done && o.id === q.answer && h("span", { className: "opt-mark" }, h(Icon, { n: "check", size: 18, sw: 2.4 })),
        done && o.id === sel && o.id !== q.answer && h("span", { className: "opt-mark" }, h(Icon, { n: "x", size: 18, sw: 2.4 })));
    })));
}

function MatchView(props) {
  var q = props.q, onResult = props.onResult;
  var leftS = useState(null), left = leftS[0], setLeft = leftS[1];
  var matchedS = useState([]), matched = matchedS[0], setMatched = matchedS[1];
  var wrongS = useState(null), wrong = wrongS[0], setWrong = wrongS[1];
  var mistakesS = useState(0), mistakes = mistakesS[0], setMistakes = mistakesS[1];
  var badS = useState([]), badIds = badS[0], setBadIds = badS[1];
  var total = q.left.length;
  var finished = matched.length === total;
  var reported = useRef(false);
  var timer = useRef(null);

  useEffect(function () { return function () { clearTimeout(timer.current); }; }, []);
  useEffect(function () {
    if (finished && !reported.current) {
      reported.current = true;
      onResult(true, null, {
        mistakes: mistakes,
        results: q.left.map(function (o) { return { id: o.id, ok: badIds.indexOf(o.id) < 0 }; })
      });
    }
  }, [finished]);

  function pickRight(id) {
    if (left === null || matched.indexOf(id) >= 0 || wrong) return;
    if (left === id) {
      setMatched(function (m) { return m.concat([id]); });
      setLeft(null);
    } else {
      setMistakes(function (m) { return m + 1; });
      setBadIds(function (b) { return b.indexOf(left) >= 0 ? b : b.concat([left]); });
      setWrong({ l: left, r: id });
      clearTimeout(timer.current);
      timer.current = setTimeout(function () { setWrong(null); setLeft(null); }, 700);
    }
  }

  return h("div", { className: "ex" },
    h("p", { className: "ex-prompt" }, q.prompt),
    h("p", { className: "muted center" },
      "Выбери иероглиф слева, затем его перевод справа. Найдено ", matched.length, " из ", total, "."),
    h("div", { className: "match" },
      h("div", { className: "match-col" }, q.left.map(function (o) {
        var m = matched.indexOf(o.id) >= 0;
        var cls = "opt match-it";
        if (m) cls += " ok";
        else if (wrong && wrong.l === o.id) cls += " bad";
        else if (left === o.id) cls += " sel";
        return h("button", {
          key: o.id, type: "button", className: cls, disabled: m,
          "aria-pressed": left === o.id,
          onClick: function () { if (!wrong) setLeft(o.id); }
        },
          h("span", { className: "zh opt-zh", lang: "zh-Hans" }, o.label),
          h(Pinyin, { py: o.py, className: "opt-sub" }));
      })),
      h("div", { className: "match-col" }, q.right.map(function (o) {
        var m = matched.indexOf(o.id) >= 0;
        var cls = "opt match-it";
        if (m) cls += " ok";
        else if (wrong && wrong.r === o.id) cls += " bad";
        return h("button", {
          key: o.id, type: "button", className: cls, disabled: m || left === null,
          onClick: function () { pickRight(o.id); }
        }, h("span", { className: "opt-ru" }, o.label));
      }))),
    h("p", { className: "muted center", "aria-live": "polite" }, mistakes > 0 && "Ошибок: " + mistakes));
}

function BuildView(props) {
  var q = props.q, onResult = props.onResult;
  var chosenS = useState([]), chosen = chosenS[0], setChosen = chosenS[1];
  var resS = useState(null), res = resS[0], setRes = resS[1];
  var hintS = useState(false), hint = hintS[0], setHint = hintS[1];
  var byK = {};
  q.bank.forEach(function (b) { byK[b.k] = b; });

  function add(k) { if (!res && chosen.indexOf(k) < 0) setChosen(function (c) { return c.concat([k]); }); }
  function remove(k) { if (!res) setChosen(function (c) { return c.filter(function (x) { return x !== k; }); }); }
  function check() {
    var ok = chosen.length === q.target.length && chosen.every(function (k, i) { return byK[k].zh === q.target[i]; });
    setRes(ok ? "ok" : "bad");
    onResult(ok, null);
  }

  return h("div", { className: "ex" },
    h("p", { className: "ex-prompt" }, q.prompt),
    h("div", { className: "ex-stage" },
      q.audio
        ? h(AudioPrompt, { text: q.audio.text, audioKey: q.audio.key, onHint: function () { setHint(true); } })
        : h("p", { className: "big-ru" }, q.ru),
      q.audio && (hint || res) && h("p", { className: "muted" }, res ? q.ru : "Подсказка: " + q.ru)),
    h("div", { className: "sentence" + (res ? " " + res : ""), "aria-live": "polite" },
      chosen.length === 0 && h("span", { className: "muted" }, "Нажимай на слова ниже"),
      chosen.map(function (k) {
        return h("button", {
          key: k, type: "button", className: "tile on", disabled: !!res,
          onClick: function () { remove(k); }
        }, h("span", { className: "zh", lang: "zh-Hans" }, byK[k].zh));
      }),
      chosen.length > 0 && h("span", { className: "zh end-mark", lang: "zh-Hans" }, q.end)),
    h("div", { className: "bank" }, q.bank.map(function (b) {
      return h("button", {
        key: b.k, type: "button", className: "tile",
        disabled: chosen.indexOf(b.k) >= 0 || !!res,
        onClick: function () { add(b.k); }
      },
        h("span", { className: "zh", lang: "zh-Hans" }, b.zh),
        h(Pinyin, { py: b.py, className: "tile-py" }));
    })),
    !res && h("div", { className: "row-actions" },
      h("button", { type: "button", className: "btn btn-ghost", disabled: !chosen.length, onClick: function () { setChosen([]); } }, "Сбросить"),
      h("button", { type: "button", className: "btn btn-primary", disabled: !chosen.length, onClick: check }, "Проверить")));
}

function answerView(q) {
  if (q.layout === "tones") return VM.toneName(Number(q.answer));
  if (q.id.indexOf("py-") === 0) return h(Pinyin, { py: q.answer });
  var w = WORD_BY_ID[q.answer];
  if (!w) return q.answer;
  if (q.cloze || q.bigRu || q.answerZh) return h("span", null, h("span", { className: "zh", lang: "zh-Hans" }, w.zh), " ", h(Pinyin, { py: w.py }));
  return w.ru;
}

function Feedback(props) {
  var q = props.q, ok = props.ok, extra = props.extra;
  var target = q.kind === "build" ? q.target.join("") + q.end : null;
  var w = q.words && q.words.length === 1 ? WORD_BY_ID[q.words[0]] : null;
  var say = target || (w ? w.zh : "") || clozeText(q);
  var audioOk = useAudioOk();
  var ref = useRef(null);
  var said = useRef(false);
  useEffect(function () { if (ref.current) ref.current.focus(); }, []);
  useEffect(function () {
    if (!say || !audioOk || said.current) return;
    if (!AUDIO.get().auto) return;
    said.current = true;
    AUDIO.speak(null, say, {});
  }, [say, audioOk]);
  return h("div", { className: "fb " + (ok ? "fb-ok" : "fb-bad"), role: "status" },
    h("div", { className: "fb-in" },
      h("div", { className: "fb-txt" },
        h("div", { className: "fb-head" },
          h("strong", null, ok ? "Верно" : "Не совсем"),
          say && h(SpeakBtn, { text: say, size: 18, hint: "ответ" })),
        !ok && target && h("p", null, "Правильно: ", h("span", { className: "zh", lang: "zh-Hans" }, target)),
        !ok && !target && q.kind === "choice" && h("p", null, "Правильный ответ: ", answerView(q)),
        q.kind === "match" && extra && extra.mistakes > 0 && h("p", { className: "muted" }, "Ошибок при сопоставлении: ", extra.mistakes, ". Награда уменьшена."),
        w && ok && h("p", null, h(Pinyin, { py: w.py }), " · ", w.ru),
        w && w.sandhi && q.tone && h("p", { className: "muted" }, w.note)),
      h("button", {
        ref: ref, type: "button", className: "btn " + (ok ? "btn-ok" : "btn-bad"),
        onClick: props.onNext
      }, props.last ? "Завершить" : "Дальше")));
}

// ------------------------------------------------------------------ знакомство со словами
function LearnCards(props) {
  var ids = props.ids;
  var iS = useState(0), i = iS[0], setI = iS[1];
  var w = WORD_BY_ID[ids[i]];
  var last = i === ids.length - 1;
  var parts = Array.from(w.zh).filter(function (c) { return VM.PARTS[c]; });

  return h("div", { className: "lesson" },
    h("header", { className: "lesson-top" },
      h("button", { type: "button", className: "icon-btn", onClick: props.onExit, "aria-label": "Выйти из урока" }, h(Icon, { n: "x" })),
      h(Bar, { value: i + 1, max: ids.length, label: "Знакомство со словами" }),
      h("span", { className: "lesson-count" }, i + 1, "/", ids.length)),
    h("main", { className: "lesson-main" },
      h("p", { className: "eyebrow" }, "Новое слово · ", w.cat),
      h("div", { className: "learn-card" },
        h(Hanzi, { size: "xxl" }, w.zh),
        h("div", { className: "learn-audio" },
          h(SpeakBtn, { text: w.zh, audioKey: "w:" + w.id, hint: "слово", label: "Слушать", size: 18 }),
          h(SpeakBtn, { text: w.zh, audioKey: "w:" + w.id + ":slow", slow: true, hint: "слово", label: "Медленно", size: 18 })),
        h(Pinyin, { py: w.py, className: "learn-py" }),
        h("p", { className: "learn-ru" }, w.ru),
        w.pos && h("p", { className: "muted small" }, w.pos),
        w.sandhi && w.note && h("p", { className: "note" }, w.note),
        w.parts && h("p", { className: "muted small" }, "Разбор: ", w.parts),
        !w.parts && parts.length > 0 && h("p", { className: "muted small" },
          parts.map(function (c) {
            return h("span", { key: c, className: "part" },
              h("span", { className: "zh", lang: "zh-Hans" }, c), " = ", VM.PARTS[c]);
          }))),
      w.ex && w.ex.zh && h("div", { className: "example" },
        h("div", { className: "ex-head" },
          h("span", { className: "eyebrow" }, "Пример"),
          h(SpeakBtn, { text: w.ex.zh, audioKey: "e:" + w.id, hint: "пример", size: 16 })),
        h("p", { className: "zh ex-zh", lang: "zh-Hans" }, w.ex.zh),
        h(Pinyin, { py: w.ex.py, className: "ex-py" }),
        h("p", { className: "muted" }, w.ex.ru))),
    h("footer", { className: "lesson-foot" },
      h("div", { className: "lesson-foot-in" },
        h("button", {
          type: "button", className: "btn btn-ghost", disabled: i === 0,
          onClick: function () { setI(i - 1); }
        }, "Назад"),
        last
          ? h("button", { type: "button", className: "btn btn-primary", onClick: props.onDone }, "Начать упражнения")
          : h("button", { type: "button", className: "btn btn-primary", onClick: function () { setI(i + 1); } }, "Дальше"))));
}

// ------------------------------------------------------------------ прогон заданий
function Runner(props) {
  var questions = props.questions, mode = props.mode, blitz = props.blitz;
  var queueS = useState(questions), queue = queueS[0], setQueue = queueS[1];
  var iS = useState(0), i = iS[0], setI = iS[1];
  var phaseS = useState("ask"), phase = phaseS[0], setPhase = phaseS[1];
  var fbS = useState({ ok: false, extra: null }), fb = fbS[0], setFb = fbS[1];
  var streakS = useState(0), streak = streakS[0], setStreak = streakS[1];
  var xpS = useState(0), xpGain = xpS[0], setXpGain = xpS[1];
  var leftS = useState(60), left = leftS[0], setLeft = leftS[1];
  var resultS = useState(null), result = resultS[0], setResult = resultS[1];
  var acc = useRef({
    originals: questions.length, firstOk: 0, wrongIds: new Set(), wrongTasks: new Set(),
    best: 0, wrongCount: 0, xp: 0, correct: 0, answered: 0
  });
  var finished = useRef(false);
  var timers = useRef([]);
  var q = queue[i];

  useEffect(function () {
    return function () { timers.current.forEach(clearTimeout); };
  }, []);

  var finish = useCallback(function () {
    if (finished.current) return;
    finished.current = true;
    var a = acc.current;
    var r = {
      mode: mode, total: blitz ? a.answered : a.originals, firstOk: a.firstOk,
      correct: a.correct, answered: a.answered,
      wrongIds: Array.from(a.wrongIds), wrongTasks: Array.from(a.wrongTasks),
      best: a.best, xp: a.xp, wrongCount: a.wrongCount,
      perfect: a.wrongCount === 0 && a.answered > 0
    };
    r.bonus = props.onComplete(r) || 0;
    setResult(r);
  }, [mode, blitz, props.onComplete]);

  useEffect(function () {
    if (!blitz || result) return void 0;
    var t = setInterval(function () { setLeft(function (l) { return l - 1; }); }, 1000);
    return function () { clearInterval(t); };
  }, [blitz, result]);

  useEffect(function () {
    if (blitz && left <= 0) finish();
  }, [blitz, left, finish]);

  var next = useCallback(function () {
    var nextIdx = i + 1;
    if (nextIdx >= queue.length) { finish(); return; }
    setI(nextIdx);
    setPhase("ask");
  }, [i, queue.length, finish]);

  function onResult(ok, picked, extra) {
    var a = acc.current;
    var first = !q.retry;
    var matchMistakes = q.kind === "match" && extra && extra.mistakes > 0;
    var cleanOk = ok && !matchMistakes;
    var xp = 0;
    if (q.kind === "match") xp = matchMistakes ? XP_RETRY : XP_FIRST;
    else if (ok) xp = first ? XP_FIRST : XP_RETRY;

    var outcomes;
    if (q.kind === "match") {
      outcomes = ((extra && extra.results) || []).map(function (r) { return { id: r.id, skill: "tr", ok: r.ok }; });
    } else if (q.kind === "build") {
      outcomes = ok ? (q.track || []).map(function (t) { return { id: t.id, skill: t.skill, ok: true }; }) : [];
    } else {
      outcomes = (q.track || []).map(function (t) { return { id: t.id, skill: t.skill, ok: ok }; });
    }

    var nextStreak = cleanOk ? streak + 1 : 0;
    a.answered += 1;
    if (ok) a.correct += 1;
    if (cleanOk && first) a.firstOk += 1;
    if (!cleanOk) a.wrongCount += 1;
    outcomes.filter(function (o) { return !o.ok; }).forEach(function (o) { a.wrongIds.add(o.id); });
    if (q.kind === "build" && !ok) a.wrongTasks.add(q.ru);
    if (nextStreak > a.best) a.best = nextStreak;
    a.xp += xp;
    setStreak(nextStreak);
    setXpGain(a.xp);
    props.onCommit({
      correct: ok, xp: xp, first: first, retry: !first, outcomes: outcomes,
      taskKey: q.taskKey, taskOk: ok, tone: !!q.tone, listen: !!q.audio, streak: nextStreak
    });
    if (!ok && first && !blitz) {
      setQueue(function (cur) { return cur.concat([Object.assign({}, q, { id: q.id + "-r", retry: true })]); });
    }
    setFb({ ok: ok, extra: extra || null });
    setPhase("fb");
    if (blitz) timers.current.push(setTimeout(next, 650));
  }

  if (result) {
    return h(ResultView, {
      r: result, title: props.title, blitz: blitz,
      onExit: props.onExit, onAgain: props.onAgain,
      againLabel: props.againLabel, backLabel: props.backLabel
    });
  }
  if (!q) return null;

  var progress = blitz ? left : i;
  var progressMax = blitz ? 60 : queue.length;

  return h("div", { className: "lesson" },
    h("header", { className: "lesson-top" },
      h("button", {
        type: "button", className: "icon-btn", onClick: props.onExit,
        "aria-label": "Выйти без сохранения результата"
      }, h(Icon, { n: "x" })),
      h(Bar, {
        value: progress, max: progressMax, tone: blitz ? "red" : "jade",
        label: blitz ? "Осталось времени" : "Прогресс"
      }),
      blitz
        ? h("span", { className: "lesson-count timer" + (left <= 10 ? " hot" : ""), "aria-live": "off" }, Math.max(left, 0), " с")
        : h("span", { className: "lesson-count" }, Math.min(i + 1, queue.length), "/", queue.length)),
    h("div", { className: "lesson-meta" },
      h("span", { className: "streak-chip" + (streak >= 3 ? " on" : "") }, h(Icon, { n: "flame", size: 16 }), " ", streak),
      h("span", { className: "xp-chip" }, "+", xpGain, " XP"),
      q.retry && h("span", { className: "pill p-learn" }, "Повтор")),
    h("main", { className: "lesson-main" },
      h("div", { key: q.id + "-" + i, className: "enter" },
        q.kind === "choice" && h(ChoiceView, { q: q, onResult: onResult }),
        q.kind === "match" && h(MatchView, { q: q, onResult: onResult }),
        q.kind === "build" && h(BuildView, { q: q, onResult: onResult })),
      phase === "fb" && !blitz && h(Feedback, {
        q: q, ok: fb.ok, extra: fb.extra, last: i + 1 >= queue.length, onNext: next
      }),
      phase === "fb" && blitz && h("div", { className: "blitz-flash " + (fb.ok ? "ok" : "bad"), "aria-hidden": "true" })));
}

function ResultView(props) {
  var r = props.r, blitz = props.blitz;
  var acc = blitz
    ? (r.answered ? Math.round(r.correct / r.answered * 100) : 0)
    : (r.total ? Math.round(r.firstOk / r.total * 100) : 0);
  var stars = acc >= 90 ? 3 : acc >= 60 ? 2 : 1;

  return h("div", { className: "lesson" },
    h("main", { className: "lesson-main result" },
      h("div", { className: "seal-big", "aria-hidden": "true" }, blitz ? "快" : "完"),
      h("h1", null, blitz ? "Время вышло" : "Готово"),
      h("p", { className: "muted" }, props.title),
      !blitz && h("div", { className: "stars", "aria-label": "Оценка: " + stars + " из 3" },
        [1, 2, 3].map(function (n) {
          return h("span", { key: n, className: n <= stars ? "on" : "" }, h(Icon, { n: "star", size: 34, sw: 1.6 }));
        })),
      h("div", { className: "res-grid" },
        h("div", null,
          h("b", null, "+", r.xp + (r.bonus || 0)),
          h("span", null, "XP", r.bonus ? " (с бонусом +" + r.bonus + ")" : "")),
        blitz
          ? h("div", null, h("b", null, r.correct), h("span", null, "верных ответов"))
          : h("div", null, h("b", null, acc, "%"), h("span", null, "с первой попытки")),
        h("div", null, h("b", null, r.best), h("span", null, "серия подряд"))),
      r.perfect && !blitz && h("p", { className: "reward" }, "Без единой ошибки. Бонус за чистое прохождение начислен."),
      (r.wrongIds.length > 0 || (r.wrongTasks && r.wrongTasks.length > 0)) && h("div", { className: "mistakes-box" },
        h("h2", null, "Над чем поработать"),
        r.wrongIds.length > 0 && h("ul", null, r.wrongIds.map(function (id) {
          var w = WORD_BY_ID[id];
          if (!w) return null;
          return h("li", { key: id },
            h(Hanzi, { size: "md" }, w.zh),
            h(Pinyin, { py: w.py }),
            h("span", { className: "muted" }, w.ru),
            h(SpeakBtn, { text: w.zh, audioKey: "w:" + w.id, hint: "слово", size: 16 }));
        })),
        r.wrongTasks && r.wrongTasks.length > 0 && h(Frag, null,
          h("p", { className: "small muted" }, "Предложения, которые не получились с первого раза:"),
          h("ul", null, r.wrongTasks.map(function (ru) {
            return h("li", { key: ru }, h("span", null, ru));
          })))),
      h("p", { className: "muted small" },
        "Ошибки сохранены. Их можно повторить на экране «Испытания»."),
      h("div", { className: "row-actions res-actions" },
        props.onAgain && h("button", { type: "button", className: "btn btn-ghost", onClick: props.onAgain }, props.againLabel || "Ещё раз"),
        h("button", { type: "button", className: "btn btn-primary", onClick: props.onExit }, props.backLabel || "Продолжить"))));
}

// ------------------------------------------------------------------ урок
function LessonFlow(props) {
  var lesson = LESSON_BY_ID[props.lessonId];
  var phaseS = useState("learn"), phase = phaseS[0], setPhase = phaseS[1];
  var runS = useState(0), run = runS[0], setRun = runS[1];
  var audioS = useState(function () { return AUDIO.available(); });
  var quizAudio = audioS[0], setQuizAudio = audioS[1];
  var questions = useMemo(function () {
    return VM.lessonQuestions(props.lessonId, { audio: quizAudio });
  }, [props.lessonId, run, quizAudio]);

  function startQuiz() {
    setQuizAudio(AUDIO.available());
    props.onCommit({ markLearning: lesson.words });
    setPhase("quiz");
  }

  if (!lesson) return null;
  if (phase === "learn") {
    return h(LearnCards, { ids: lesson.words, onDone: startQuiz, onExit: props.onExit });
  }
  return h(Runner, {
    key: run,
    title: "Урок " + lesson.n + " · " + lesson.title,
    questions: questions,
    mode: "lesson",
    onCommit: props.onCommit,
    onComplete: props.onComplete,
    onExit: props.onExit,
    onAgain: function () { setRun(function (n) { return n + 1; }); },
    againLabel: "Пройти ещё раз",
    backLabel: "К пути обучения"
  });
}

// ------------------------------------------------------------------ путь
function LevelBar(props) {
  return h("div", { className: "level-bar", role: "tablist", "aria-label": "Уровень HSK" },
    LEVELS.map(function (l) {
      var soon = l.state !== "ready";
      var on = l.id === props.levelId;
      var pr = VM.levelProgress(props.s, l.id);
      return h("button", {
        key: l.id, type: "button", role: "tab", "aria-selected": on,
        className: "level-chip" + (on ? " on" : "") + (soon ? " soon" : ""),
        "aria-disabled": soon ? "true" : void 0,
        onClick: function () { if (!soon) props.onPick(l.id); }
      },
        h("span", { className: "zh level-zh", lang: "zh-Hans" }, l.zh),
        h("span", { className: "level-tx" },
          h("b", null, l.title),
          h("span", { className: "small muted" },
            soon ? "скоро" : pr.done + " из " + pr.total + " уроков")),
        soon && h(Icon, { n: "lock", size: 14 }));
    }));
}

function PathScreen(props) {
  var s = props.s;
  var levelId = props.levelId;
  var lv = null;
  LEVELS.forEach(function (l) { if (l.id === levelId) lv = l; });
  if (!lv) lv = LEVELS[0];

  var pr = VM.levelProgress(s, lv.id);
  var nextId = VM.nextLessonId(s, lv.id);
  var nextLesson = nextId ? LESSON_BY_ID[nextId] : null;
  var learnedHere = VM.learnedOfLevel(s, lv.id).length;
  var lvInfo = VM.levelInfo(s.xp);
  var audioOk = useAudioOk();

  var counts = useMemo(function () {
    var m = {};
    CAT.lessons.forEach(function (l) { m[l.id] = VM.lessonQuestions(l.id, { audio: audioOk }).length; });
    return m;
  }, [audioOk]);

  var sections = CAT.sections.filter(function (sec) { return sec.level === lv.id; });
  var ready = lv.state === "ready";

  return h("div", { className: "screen" },
    h(PageHead, { title: "Путь обучения", zh: "学习之路", s: s }),
    h(LevelBar, { s: s, levelId: lv.id, onPick: props.setLevelId }),

    h("section", { className: "hero" },
      h("div", { className: "hero-l" },
        h("p", { className: "eyebrow" }, "Текущий уровень"),
        h("h2", null, lv.title, " ", h("span", { className: "muted" }, "· ", lv.zh)),
        h("p", { className: "muted" }, ready
          ? lv.wordCount + " слов · " + pr.done + " из " + pr.total + " уроков пройдено"
          : "Уровень готовится: " + lv.blurb),
        h("div", { className: "hero-prog" },
          h(Bar, { value: pr.done, max: Math.max(pr.total, 1), label: "Пройдено уроков" }),
          h("span", { className: "small muted" },
            "Слов начато: ", learnedHere, " из ", lv.wordCount)),
        props.rv.dueWords > 0 && h("div", { className: "due-line" },
          h("span", null, "Ждут повторения: ", h("b", null, VM.plWords(props.rv.dueWords))),
          h("button", {
            type: "button", className: "btn btn-ghost",
            onClick: function () { props.startReview("due"); }
          }, "Повторить")),
        ready && nextLesson && h("button", {
          type: "button", className: "btn btn-primary btn-lg",
          onClick: function () { props.startLesson(nextLesson.id); }
        },
          (s.lessons[nextLesson.id] && s.lessons[nextLesson.id].done ? "Повторить урок " : "Продолжить: урок ") + nextLesson.n,
          " ", h(Icon, { n: "arrow", size: 18 })),
        ready && !nextLesson && h("p", { className: "reward" }, "Все уроки уровня пройдены. Отличная работа!"),
        !ready && h("p", { className: "small muted" }, "Этот уровень ещё готовится.")),
      h("div", { className: "hero-r", "aria-hidden": "true" },
        h("div", { className: "hero-char zh" }, lv.zh ? lv.zh[0] : "学"),
        h("span", { className: "hero-lv" }, "Ур. ", lvInfo.level, " · ", lvInfo.title))),

    sections.map(function (sec) {
      var done = sec.lessons.filter(function (l) { return s.lessons[l.id] && s.lessons[l.id].done; }).length;
      return h("section", { key: sec.id, className: "sec" },
        h("div", { className: "sec-head" },
          h("span", { className: "zh sec-zh", lang: "zh-Hans" }, sec.zh),
          h("h3", null, sec.title),
          h("span", { className: "small muted sec-progress" }, done, "/", sec.lessons.length)),
        h("ol", { className: "nodes" }, sec.lessons.map(function (l) {
          var st = s.lessons[l.id];
          var isDone = !!(st && st.done);
          var open = VM.lessonUnlocked(s, l.id);
          var sub;
          if (isDone) sub = "Лучший результат: " + st.best + "% · уроков пройдено: " + st.runs;
          else if (open) sub = l.words.length + " слов · " + (counts[l.id] || 0) + " заданий";
          else {
            var list = CAT.lessonsOfLevel[l.level] || [];
            var idx = list.findIndex(function (x) { return x.id === l.id; });
            var prev = idx > 0 ? list[idx - 1] : null;
            sub = prev ? "Сначала пройди урок " + prev.n : "Закрыт";
          }
          var cls = "node-btn" + (isDone ? " done" : open ? " open" : " locked");
          return h("li", { key: l.id },
            h("button", {
              type: "button", className: cls,
              "aria-label": l.title + (open ? (isDone ? ", пройден" : ", доступен") : ", закрыт"),
              onClick: function () {
                if (open) props.startLesson(l.id);
                else props.toast("Сначала пройди предыдущий урок.");
              }
            },
              h("span", { className: "node-ic" },
                isDone ? h(Icon, { n: "check", size: 24, sw: 2.4 })
                  : open ? h("span", { className: "zh", lang: "zh-Hans" }, l.zh || String(l.n))
                    : h(Icon, { n: "lock", size: 20 })),
              h("span", { className: "node-tx" },
                h("b", null, "Урок ", l.n, ". ", l.title),
                h("span", { className: "muted small" }, sub))));
        })));
    }));
}

// ------------------------------------------------------------------ гримуар
function WordSkills(props) {
  var ws = props.ws;
  var today = VM.dayKey();
  var conf = VM.confidence(ws);
  var last = VM.wordLast(ws);
  return h("div", { className: "skills" },
    h("p", { className: "small" },
      h("b", null, "Уверенность: ", VM.confLabel(conf), conf !== null ? " (" + conf + "%)" : ""),
      " · проверено навыков: ", VM.wordSkills(ws).length, " из ", VM.SKILLS.length,
      last ? " · последняя попытка: " + VM.fmtDate(last) : ""),
    h("ul", { className: "sk-list" }, VM.SKILLS.map(function (k) {
      var v = ws.sk[k.id];
      var tested = v && v.ok + v.bad > 0;
      return h("li", { key: k.id },
        h("span", { className: "sk-name", title: k.hint }, k.title),
        tested
          ? h(Frag, null,
            h("span", { className: "steps", "aria-label": "Шаг повторения " + v.step + " из 5" },
              [1, 2, 3, 4, 5].map(function (n) { return h("i", { key: n, className: n <= v.step ? "on" : "" }); })),
            h("span", { className: "small muted" },
              "верно ", v.ok, ", ошибок ", v.bad, " · ",
              !v.due || v.due <= today ? "пора повторить" : "повтор " + VM.fmtDate(v.due)))
          : h("span", { className: "small muted" }, "не проверялось"));
    })),
    VM.wordLegacy(ws) && h("p", { className: "small muted" },
      "Ответы из прошлой версии: по навыкам статистики нет. Слово ждёт первого повторения."));
}

function Grimoire(props) {
  var s = props.s, setWord = props.setWord;
  var qS = useState(""), query = qS[0], setQ = qS[1];
  var catS = useState("all"), cat = catS[0], setCat = catS[1];
  var stS = useState("all"), st = stS[0], setSt = stS[1];
  var lvS = useState("all"), lv = lvS[0], setLv = lvS[1];
  var savedS = useState(false), onlySaved = savedS[0], setOnlySaved = savedS[1];
  var openS = useState(null), open = openS[0], setOpen = openS[1];
  var limS = useState(60), limit = limS[0], setLimit = limS[1];

  var cats = useMemo(function () {
    var out = [];
    WORDS.forEach(function (w) {
      if (lv !== "all" && w.level !== lv) return;
      if (out.indexOf(w.cat) < 0) out.push(w.cat);
    });
    return out;
  }, [lv]);

  useEffect(function () { setLimit(60); }, [query, cat, st, lv, onlySaved]);

  var list = useMemo(function () {
    var n = VM.normText(query.trim());
    return WORDS.filter(function (w) {
      var ws = s.words[w.id];
      if (!ws) return false;
      if (lv !== "all" && w.level !== lv) return false;
      if (cat !== "all" && w.cat !== cat) return false;
      if (st !== "all" && VM.effStatus(ws) !== st) return false;
      if (onlySaved && !ws.saved) return false;
      if (!n) return true;
      return w.zh.indexOf(query.trim()) >= 0
        || VM.normText(w.py).replace(/\s/g, "").indexOf(n.replace(/\s/g, "")) >= 0
        || VM.normText(w.ru).indexOf(n) >= 0;
    });
  }, [query, cat, st, lv, onlySaved, s.words]);

  var savedCount = Object.keys(s.words).filter(function (id) { return s.words[id].saved; }).length;
  var visible = list.slice(0, limit);

  return h("div", { className: "screen" },
    h(PageHead, {
      title: "Гримуар", zh: "词典",
      sub: "Словарь: " + WORDS.length + " слов с разбором, примерами и расписанием повторений.",
      s: s
    }),
    h("div", { className: "filters" },
      h("label", { className: "search", htmlFor: "gq" },
        h(Icon, { n: "search", size: 18 }),
        h("input", {
          id: "gq", type: "search", value: query,
          onChange: function (e) { setQ(e.target.value); },
          placeholder: "Иероглиф, пиньинь или перевод", autoComplete: "off"
        })),
      h("div", { className: "filter-row" },
        h("label", { className: "sel" },
          h("span", { className: "sr" }, "Уровень"),
          h("select", { "aria-label": "Уровень", value: lv, onChange: function (e) { setLv(e.target.value); } },
            h("option", { value: "all" }, "Все уровни"),
            LEVELS.map(function (l) { return h("option", { key: l.id, value: l.id }, l.title); }))),
        h("label", { className: "sel" },
          h("span", { className: "sr" }, "Категория"),
          h("select", { value: cat, onChange: function (e) { setCat(e.target.value); } },
            h("option", { value: "all" }, "Все категории"),
            cats.map(function (c) { return h("option", { key: c, value: c }, c); }))),
        h("label", { className: "sel" },
          h("span", { className: "sr" }, "Статус"),
          h("select", { value: st, onChange: function (e) { setSt(e.target.value); } },
            h("option", { value: "all" }, "Любой статус"),
            h("option", { value: "new" }, "Новое"),
            h("option", { value: "learning" }, "Учу"),
            h("option", { value: "known" }, "Знаю"))),
        h("button", {
          type: "button", className: "btn btn-chip" + (onlySaved ? " on" : ""),
          "aria-pressed": onlySaved,
          onClick: function () { setOnlySaved(!onlySaved); }
        }, h(Icon, { n: "bookmark", size: 16 }), " Мои слова · ", savedCount),
        h("button", {
          type: "button", className: "btn btn-chip",
          onClick: function () { setQ(""); setCat("all"); setSt("all"); setLv("all"); setOnlySaved(false); }
        }, "Сбросить")),
      h("p", { className: "small muted" }, "Найдено: ", list.length, list.length > limit ? " · показано " + limit : "")),

    list.length === 0
      ? h("div", { className: "empty" },
        h(Icon, { n: "search", size: 28 }),
        h("p", null, "Ничего не нашлось. Попробуй другой запрос или сбрось фильтры."))
      : h("div", { className: "words" }, visible.map(function (w) {
        var ws = s.words[w.id];
        var isOpen = open === w.id;
        var due = VM.wordDue(ws, VM.dayKey());
        return h("li", { key: w.id, className: "wcard" + (isOpen ? " open" : "") },
          h("div", { className: "wrow" },
            h("button", {
              type: "button", className: "wmain", "aria-expanded": isOpen,
              onClick: function () { setOpen(isOpen ? null : w.id); }
            },
              h(Hanzi, { size: "lg" }, w.zh),
              h("span", { className: "wtx" },
                h(Pinyin, { py: w.py, className: "wpy" }),
                h("span", { className: "wru" }, w.ru),
                due && due <= VM.dayKey() && h("span", { className: "pill p-due due-tag" }, "Пора повторить"))),
            h(StatusPill, { status: VM.effStatus(ws) }),
            h(SpeakBtn, { text: w.zh, audioKey: "w:" + w.id, hint: "слово", size: 18 }),
            h("button", {
              type: "button", className: "icon-btn save" + (ws.saved ? " on" : ""),
              "aria-pressed": ws.saved,
              "aria-label": ws.saved ? "Убрать из моих слов" : "Добавить в мои слова",
              onClick: function () { setWord(w.id, { saved: !ws.saved }); }
            }, h(Icon, { n: "bookmark", size: 20 }))),
          isOpen && h("div", { className: "wdetail" },
            h("p", { className: "small muted" }, w.cat, " · ", w.pos || "часть речи не указана",
              " · Урок ", (LESSON_BY_ID[w.lesson] ? LESSON_BY_ID[w.lesson].n : "—")),
            w.ex && w.ex.zh && h(Frag, null,
              h("div", { className: "ex-head" },
                h("span", { className: "eyebrow" }, "Пример"),
                h(SpeakBtn, { text: w.ex.zh, audioKey: "e:" + w.id, hint: "пример", size: 16 })),
              h("p", { className: "zh ex-zh", lang: "zh-Hans" }, w.ex.zh),
              h(Pinyin, { py: w.ex.py, className: "ex-py" }),
              h("p", { className: "muted" }, w.ex.ru)),
            w.note && h("p", { className: "note" }, w.note),
            h(WordSkills, { ws: ws }),
            h("p", { className: "small muted" },
              "Статус по результатам: ",
              { new: "Новое", learning: "Учу", known: "Знаю" }[ws.status],
              ". Можно отметить вручную, это не влияет на расписание повторений."),
            h("div", { className: "status-set", role: "group", "aria-label": "Статус запоминания" },
              [[null, "Авто"], ["new", "Новое"], ["learning", "Учу"], ["known", "Знаю"]].map(function (pair) {
                var k = pair[0], label = pair[1];
                return h("button", {
                  key: label, type: "button",
                  className: "btn btn-chip" + (ws.manual === k ? " on" : ""),
                  "aria-pressed": ws.manual === k,
                  onClick: function () { setWord(w.id, { manual: k }); }
                }, label);
              })),
            h("p", { className: "muted small" },
              "Всего ответов верно: ", ws.ok, " · с ошибкой: ", ws.bad)));
      })),
    list.length > limit && h("div", { className: "more-row" },
      h("button", {
        type: "button", className: "btn btn-ghost",
        onClick: function () { setLimit(limit + 60); }
      }, "Показать ещё ", Math.min(60, list.length - limit))));
}

// ------------------------------------------------------------------ академия
function ToneContour(props) {
  var paths = {
    1: "M6 8 L54 8", 2: "M6 30 L54 8", 3: "M6 22 Q22 44 30 40 T54 10",
    4: "M6 6 L54 40", 5: "M10 34 L26 34"
  };
  return h("svg", {
    viewBox: "0 0 60 48", width: "84", height: "64",
    className: "contour t" + props.t, "aria-hidden": "true"
  },
    h("g", { stroke: "var(--line)", strokeWidth: "1" },
      [6, 17, 28, 39].map(function (y) { return h("line", { key: y, x1: "2", x2: "58", y1: y, y2: y }); })),
    h("path", { d: paths[props.t], fill: "none", stroke: "currentColor", strokeWidth: "3.4", strokeLinecap: "round" }));
}

function TonesPanel() {
  return h("div", { className: "panel" },
    h("p", { className: "lead" },
      "В китайском высота голоса меняет значение слога. Ниже контуры четырёх тонов и нейтральный тон. Нажми на динамик, чтобы услышать пример."),
    h("div", { className: "tone-grid" }, [1, 2, 3, 4, 5].map(function (t) {
      var i = VM.TONE_INFO[t];
      return h("div", { key: t, className: "tone-card" },
        h(ToneContour, { t: t }),
        h("div", null,
          h("h4", null, h("b", { className: "t" + t }, i.mark), " ", i.name),
          h("p", { className: "small muted" }, i.short),
          h("p", { className: "small" }, i.desc),
          h("p", { className: "tone-ex" },
            h(SpeakBtn, { text: i.ex.zh, hint: "пример тона", size: 16 }),
            h(Hanzi, { size: "md" }, i.ex.zh), " ",
            h(Pinyin, { py: i.ex.py }), " ",
            h("span", { className: "muted small" }, i.ex.ru))));
    })),
    h("h3", null, "Как ставится знак тона"),
    h("ul", { className: "plain" },
      h("li", null, "Знак ставится над гласной: nǐ, hǎo, jiào."),
      h("li", null, "Если есть a, знак над ней: hǎo. Если нет a, но есть e или o, то над ними: xiè."),
      h("li", null, "В сочетании iu и ui знак ставится над последней гласной: liú, duì.")),
    h("h3", null, "Изменения тонов"),
    h("ul", { className: "plain" },
      h("li", null,
        h("b", null, "Два третьих тона подряд."),
        " Первый произносится как второй. Пишется ", h(Pinyin, { py: "nǐ hǎo" }),
        ", звучит как ", h("span", { className: "t2" }, "ní hǎo"), "."),
      h("li", null,
        h("b", null, "不 перед четвёртым тоном."),
        " Читается bú: ", h(Pinyin, { py: "bù shì" }), " → ", h("span", { className: "t2" }, "bú shì"), "."),
      h("li", null,
        h("b", null, "一 перед четвёртым тоном."),
        " Читается yí: ", h(Pinyin, { py: "yī" }), " → ", h("span", { className: "t2" }, "yí"), ".")));
}

function RadicalsPanel() {
  var iS = useState(0), i = iS[0], setI = iS[1];
  var r = VM.RADICALS[i];
  return h("div", { className: "panel" },
    h("p", { className: "lead" },
      "Компоненты подсказывают смысл или звучание знака. Выбери компонент, чтобы увидеть примеры."),
    h("div", { className: "rad-grid", role: "tablist", "aria-label": "Компоненты" },
      VM.RADICALS.map(function (x, k) {
        return h("button", {
          key: x.c, type: "button", role: "tab", "aria-selected": k === i,
          className: "rad" + (k === i ? " on" : ""),
          onClick: function () { setI(k); }
        }, h("span", { className: "zh", lang: "zh-Hans" }, x.c));
      })),
    h("div", { className: "rad-detail" },
      h(Hanzi, { size: "xxl" }, r.c),
      h("div", null,
        h("h3", null, r.name),
        h(Pinyin, { py: r.py }),
        h("p", { className: "small" }, r.note))),
    h("h4", null, "Знаки с этим компонентом"),
    h("ul", { className: "chips-list" }, r.ex.map(function (x) {
      return h("li", { key: x[0] },
        h(Hanzi, { size: "lg" }, x[0]),
        h(Pinyin, { py: x[1] }),
        h("span", { className: "muted small" }, x[2]));
    })));
}

function LayoutIcon(props) {
  var f = "var(--bg-3)", st = "var(--ink-2)";
  var b = { fill: f, stroke: st, strokeWidth: 1.5, rx: 3 };
  return h("svg", { viewBox: "0 0 60 60", width: "64", height: "64", "aria-hidden": "true" },
    props.kind === "lr" && h(Frag, null,
      h("rect", { x: "6", y: "6", width: "22", height: "48", fill: b.fill, stroke: b.stroke, strokeWidth: b.strokeWidth, rx: b.rx }),
      h("rect", { x: "32", y: "6", width: "22", height: "48", fill: b.fill, stroke: b.stroke, strokeWidth: b.strokeWidth, rx: b.rx })),
    props.kind === "tb" && h(Frag, null,
      h("rect", { x: "6", y: "6", width: "48", height: "22", fill: b.fill, stroke: b.stroke, strokeWidth: b.strokeWidth, rx: b.rx }),
      h("rect", { x: "6", y: "32", width: "48", height: "22", fill: b.fill, stroke: b.stroke, strokeWidth: b.strokeWidth, rx: b.rx })),
    props.kind === "enc" && h(Frag, null,
      h("rect", { x: "6", y: "6", width: "48", height: "48", fill: b.fill, stroke: b.stroke, strokeWidth: b.strokeWidth, rx: b.rx }),
      h("rect", { x: "19", y: "19", width: "22", height: "22", fill: "var(--accent-soft)", stroke: b.stroke, strokeWidth: b.strokeWidth, rx: b.rx })),
    props.kind === "semi" && h(Frag, null,
      h("path", { d: "M54 8 H8 V52 H20", fill: "none", stroke: st, strokeWidth: "1.5" }),
      h("rect", { x: "22", y: "22", width: "26", height: "26", fill: "var(--accent-soft)", stroke: b.stroke, strokeWidth: b.strokeWidth, rx: b.rx })));
}

function StructurePanel() {
  var roundS = useState(0), round = roundS[0], setRound = roundS[1];
  var scoreS = useState(0), score = scoreS[0], setScore = scoreS[1];
  var pickS = useState(null), pickd = pickS[0], setPickd = pickS[1];
  var order = useMemo(function () { return VM.shuffle(VM.COMPOSE); }, []);
  var cur = order[round];
  var opts = useMemo(function () {
    if (!cur) return [];
    var others = VM.COMPOSE.filter(function (c) { return c.ans !== cur.ans; })
      .map(function (c) { return c.ans; });
    return VM.shuffle([cur.ans].concat(VM.pick(others, 3)));
  }, [round, cur]);
  var finished = round >= order.length;

  function answer(ch) {
    if (pickd) return;
    setPickd(ch);
    if (ch === cur.ans) setScore(function (x) { return x + 1; });
  }

  return h("div", { className: "panel" },
    h("p", { className: "lead" },
      "Большинство знаков состоят из нескольких компонентов. Есть четыре основные схемы."),
    h("div", { className: "struct-grid" }, VM.STRUCTS.map(function (x) {
      return h("div", { key: x.id, className: "struct" },
        h(LayoutIcon, { kind: x.layout }),
        h("div", null,
          h("h4", null, x.name),
          h("p", { className: "small muted" }, x.note),
          h("ul", { className: "chips-list tight" }, x.ex.map(function (e) {
            return h("li", { key: e.ch },
              h(Hanzi, { size: "lg" }, e.ch),
              h("span", { className: "small" }, e.parts.join(" + ")),
              h(Pinyin, { py: e.py }));
          }))));
    })),
    h("h3", null, "Мини-игра: собери знак"),
    finished
      ? h("div", { className: "game-end" },
        h("p", null, "Результат: ", score, " из ", order.length, "."),
        h("button", {
          type: "button", className: "btn btn-primary",
          onClick: function () { setRound(0); setScore(0); setPickd(null); }
        }, "Сыграть ещё раз"))
      : h("div", { className: "game" },
        h("p", { className: "small muted" },
          "Раунд ", round + 1, " из ", order.length, ". XP за эту игру не начисляется."),
        h("p", { className: "compose zh", lang: "zh-Hans" },
          h("span", null, cur.a), h("i", null, "+"), h("span", null, cur.b),
          h("i", null, "="), h("span", null, "?")),
        h("p", { className: "muted center" }, "Значение: ", cur.ru),
        h("div", { className: "opts opts-4" }, opts.map(function (ch) {
          var cls = "opt";
          if (pickd) cls += ch === cur.ans ? " ok" : ch === pickd ? " bad" : " dim";
          return h("button", {
            key: ch, type: "button", className: cls, disabled: !!pickd,
            onClick: function () { answer(ch); }
          }, h("span", { className: "zh opt-zh", lang: "zh-Hans" }, ch));
        })),
        pickd && h("div", { className: "row-actions" },
          h("span", { className: "muted" },
            pickd === cur.ans ? "Верно" : "Верный ответ: " + cur.ans, ". ", h(Pinyin, { py: cur.py })),
          h("button", {
            type: "button", className: "btn btn-primary",
            onClick: function () { setPickd(null); setRound(function (r) { return r + 1; }); }
          }, "Дальше"))));
}

function StrokeDemo(props) {
  var item = props.item;
  var stepS = useState(item.strokes.length), step = stepS[0], setStep = stepS[1];
  var tickS = useState(0), tick = tickS[0], setTick = tickS[1];
  var timer = useRef(null);
  var n = item.strokes.length;

  useEffect(function () {
    setStep(item.strokes.length);
    setTick(0);
    clearInterval(timer.current);
  }, [item.ch]);
  useEffect(function () { return function () { clearInterval(timer.current); }; }, []);

  function play() {
    clearInterval(timer.current);
    var k = 0;
    setStep(0);
    timer.current = setInterval(function () {
      k += 1;
      setStep(k);
      setTick(function (t) { return t + 1; });
      if (k >= n) clearInterval(timer.current);
    }, 900);
  }

  var cur = step > 0 ? item.strokes[step - 1] : null;

  return h("div", { className: "stroke-demo" },
    h("svg", {
      viewBox: "0 0 100 100", className: "stroke-svg", role: "img",
      "aria-label": "Схема написания знака " + item.ch
    },
      h("g", { stroke: "var(--line)", strokeWidth: "0.6", strokeDasharray: "2 2" },
        h("line", { x1: "50", y1: "0", x2: "50", y2: "100" }),
        h("line", { x1: "0", y1: "50", x2: "100", y2: "50" })),
      item.strokes.map(function (st, k) {
        if (k >= step) return null;
        return h("path", {
          key: k + "-" + tick, d: st.d, pathLength: "1", fill: "none",
          strokeLinecap: "round", strokeLinejoin: "round",
          className: "stroke-path" + (k === step - 1 ? " cur" : ""),
          strokeWidth: k === step - 1 ? 5.5 : 4.5
        });
      })),
    h("div", { className: "stroke-info" },
      h("h4", null,
        h(Hanzi, { size: "md" }, item.ch), " ",
        h(Pinyin, { py: item.py }), " ",
        h("span", { className: "muted small" }, item.ru)),
      h("p", { className: "small", "aria-live": "polite" },
        cur
          ? h(Frag, null,
            "Черта ", step, " из ", n, ": ",
            h("b", { className: "zh", lang: "zh-Hans" }, cur.n), " ",
            h(Pinyin, { py: cur.py }))
          : "Нажми «Дальше» или «Показать по порядку»."),
      h("div", { className: "stroke-steps" }, item.strokes.map(function (st, k) {
        return h("span", { key: k, className: "dot" + (k < step ? " on" : "") });
      })),
      h("div", { className: "row-actions left" },
        h("button", {
          type: "button", className: "btn btn-ghost", disabled: step === 0,
          onClick: function () { clearInterval(timer.current); setStep(step - 1); }
        }, "Назад"),
        h("button", {
          type: "button", className: "btn btn-ghost", disabled: step >= n,
          onClick: function () { clearInterval(timer.current); setStep(step + 1); setTick(function (t) { return t + 1; }); }
        }, "Дальше"),
        h("button", { type: "button", className: "btn btn-primary", onClick: play }, "Показать по порядку"))));
}

function StrokesPanel() {
  var iS = useState(3), i = iS[0], setI = iS[1];
  return h("div", { className: "panel" },
    h("p", { className: "lead" },
      "Знаки пишутся чертами в строгом порядке. Ниже основные черты, правила и пошаговая схема для 10 знаков."),
    h("p", { className: "note" },
      "Схема упрощённая: линии нарисованы вручную для обучения и не повторяют контуры шрифта. В этой версии нет проверки твоего письма."),
    h("div", { className: "rad-grid", role: "tablist", "aria-label": "Знаки" },
      VM.STROKE_CHARS.map(function (x, k) {
        return h("button", {
          key: x.ch, type: "button", role: "tab", "aria-selected": k === i,
          className: "rad" + (k === i ? " on" : ""),
          onClick: function () { setI(k); }
        }, h("span", { className: "zh", lang: "zh-Hans" }, x.ch));
      })),
    h(StrokeDemo, { item: VM.STROKE_CHARS[i] }),
    h("h3", null, "Основные черты"),
    h("div", { className: "chips-list" }, VM.STROKE_NAMES.map(function (x) {
      return h("li", { key: x[0] },
        h("b", { className: "zh", lang: "zh-Hans" }, x[0]), " ",
        h(Pinyin, { py: x[1] }),
        h("span", { className: "muted small" }, x[2]));
    })),
    h("h3", null, "Правила порядка"),
    h("ul", { className: "rules" }, VM.STROKE_RULES.map(function (x) {
      return h("li", { key: x[0] },
        h("span", { className: "zh", lang: "zh-Hans" }, x[2]),
        h("span", null, h("b", null, x[0]), " — ", x[1]));
    })));
}

function GrammarPanel() {
  var openS = useState("g1"), open = openS[0], setOpen = openS[1];
  return h("div", { className: "panel" },
    h("p", { className: "lead" }, "Семь конструкций, с которых начинается китайская грамматика."),
    h("ul", { className: "gram" }, VM.GRAMMAR.map(function (g) {
      var o = open === g.id;
      return h("li", { key: g.id, className: o ? "open" : "" },
        h("button", {
          type: "button", className: "gram-h", "aria-expanded": o,
          onClick: function () { setOpen(o ? null : g.id); }
        },
          h("span", null, h("b", null, g.title), h("span", { className: "formula" }, g.formula)),
          h("span", { className: "chev", "aria-hidden": "true" }, o ? "−" : "+")),
        o && h("div", { className: "gram-b" },
          h("p", null, g.text),
          g.ex.map(function (ex) {
            return h("div", { key: ex[0], className: "example" },
              h("p", { className: "zh ex-zh", lang: "zh-Hans" }, ex[0], " ",
                h(SpeakBtn, { text: ex[0], hint: "пример", size: 16 })),
              h(Pinyin, { py: ex[1], className: "ex-py" }),
              h("p", { className: "muted" }, ex[2]));
          })));
    })));
}

function Academy(props) {
  var sec = props.sec;
  var cur = VM.ACADEMY.filter(function (a) { return a.id === sec; })[0];
  if (!cur) {
    return h("div", { className: "screen" },
      h(PageHead, {
        title: "Академия", zh: "学院",
        sub: "Справочные материалы. Их можно читать в любом порядке.", s: props.s
      }),
      h("ul", { className: "acad-list" }, VM.ACADEMY.map(function (a) {
        return h("li", { key: a.id },
          h("button", {
            type: "button", className: "acad-card",
            onClick: function () { props.setSec(a.id); props.openSection(a.id); }
          },
            h("span", { className: "zh acad-zh", lang: "zh-Hans" }, a.zh),
            h("span", { className: "acad-tx" },
              h("b", null, a.title),
              h("span", { className: "muted small" }, a.desc)),
            props.s.academy[a.id] && h("span", { className: "pill p-known" }, "Открыто"),
            h(Icon, { n: "arrow", size: 18 })));
      })));
  }
  return h("div", { className: "screen" },
    h("button", { type: "button", className: "back", onClick: function () { props.setSec(null); } },
      h(Icon, { n: "back", size: 18 }), " Академия"),
    h(PageHead, { title: cur.title, zh: cur.zh, s: props.s }),
    sec === "radicals" && h(RadicalsPanel, null),
    sec === "structure" && h(StructurePanel, null),
    sec === "strokes" && h(StrokesPanel, null),
    sec === "tones" && h(TonesPanel, null),
    sec === "grammar" && h(GrammarPanel, null));
}

// ------------------------------------------------------------------ испытания
function challengeAvailability(id, s, audioOk) {
  var anyDone = VM.lessonsDone(s) >= 1;
  if (!anyDone) return { ok: false, hint: "Сначала пройди первый урок" };
  var learned = VM.learnedWords(s).length;
  if (id === "listen" && !audioOk) return { ok: false, hint: "Нужен китайский голос в браузере" };
  if ((id === "blitz" || id === "review" || id === "due") && learned < 1) {
    return { ok: false, hint: "Нужно хотя бы одно изученное слово" };
  }
  if (id === "tones" && learned < 2) return { ok: false, hint: "Нужно хотя бы два слова с тонами" };
  if (id === "listen") {
    return learned >= 2
      ? { ok: true, hint: "6–8 заданий" }
      : { ok: false, hint: "Нужно хотя бы два изученных слова" };
  }
  if (id === "tones") return { ok: true, hint: "8 заданий" };
  if (id === "blitz") return { ok: true, hint: "60 секунд" };
  return { ok: true, hint: "5 заданий" };
}

function ReviewPanel(props) {
  var rv = props.rv;
  var nextTxt = rv.next
    ? "Следующее повторение: " + VM.fmtDate(rv.next) + "."
    : rv.learned ? "Пройди задания, и слова встанут в расписание."
      : "Повторять пока нечего: сначала пройди урок.";
  return h("section", { className: "card review-card", "aria-labelledby": "rv-h" },
    h("div", { className: "rv-head" },
      h("div", null,
        h("h2", { id: "rv-h" }, "Повторение"),
        h("p", { className: "rv-count" + (rv.dueWords ? " on" : "") },
          rv.dueWords
            ? h(Frag, null, "Ждут повторения: ", h("b", null, VM.plWords(rv.dueWords)))
            : "Сейчас повторять нечего")),
      h("span", { className: "zh rv-zh", lang: "zh-Hans", "aria-hidden": "true" }, "复")),
    !rv.dueWords && h("p", { className: "small muted" }, nextTxt),
    rv.dueItems > REVIEW_LIMIT && h("p", { className: "small muted" },
      "За один раз берутся ", REVIEW_LIMIT, " самых просроченных заданий."),
    h("div", { className: "rv-actions" },
      h("button", {
        type: "button", className: "btn btn-primary", disabled: !rv.dueWords,
        onClick: function () { props.startChallenge("due"); }
      }, "Повторить слова", rv.dueWords ? " · " + rv.dueWords : ""),
      h("button", {
        type: "button", className: "btn btn-ghost", disabled: !rv.mistakes,
        onClick: function () { props.startChallenge("mistakes"); }
      }, "Ошибки", rv.mistakes ? " · " + rv.mistakes : ""),
      h("button", {
        type: "button", className: "btn btn-ghost", disabled: !rv.learned,
        onClick: function () { props.startChallenge("review"); }
      }, "Все изученные", rv.learned ? " · " + rv.learned : "")));
}

function ChallengesScreen(props) {
  var audioOk = useAudioOk();
  return h("div", { className: "screen" },
    h(PageHead, {
      title: "Испытания", zh: "挑战",
      sub: "Повторение и тренировочные режимы. Используются слова, которые ты уже начал учить.",
      s: props.s
    }),
    h(ReviewPanel, { rv: props.rv, startChallenge: props.startChallenge }),
    h("h2", { className: "sec-title" }, "Тренировки"),
    h("ul", { className: "ch-grid" }, VM.CHALLENGES.map(function (c) {
      var av = challengeAvailability(c.id, props.s, audioOk);
      var rec = props.s.ch[c.id];
      return h("li", { key: c.id, className: "ch-card" + (av.ok ? "" : " off") },
        h("div", { className: "ch-top" },
          h("span", { className: "zh ch-zh", lang: "zh-Hans" }, c.zh),
          h(Icon, { n: c.icon, size: 22 })),
        h("h3", null, c.title),
        h("p", { className: "small muted" }, c.desc),
        h("p", { className: "small ch-hint" },
          av.hint,
          rec ? (c.id === "blitz" ? " · рекорд: " + rec.best : " · лучший: " + rec.best + "%") : ""),
        av.ok
          ? h("button", { type: "button", className: "btn btn-primary", onClick: function () { props.startChallenge(c.id); } }, "Начать")
          : h("button", { type: "button", className: "btn btn-ghost", onClick: props.goPath }, "К пути обучения"));
    })));
}

// ------------------------------------------------------------------ профиль
function ActivityStrip(props) {
  var s = props.s;
  var days = [];
  for (var k = 13; k >= 0; k--) {
    var d = new Date();
    d.setDate(d.getDate() - k);
    days.push({ key: VM.dayKey(d), label: ["вс", "пн", "вт", "ср", "чт", "пт", "сб"][d.getDay()] });
  }
  var max = Math.max(10, Math.max.apply(null, days.map(function (d) { return s.activity[d.key] || 0; })));
  return h("div", {
    className: "activity", role: "img",
    "aria-label": "XP за последние 14 дней"
  }, days.map(function (d) {
    var v = s.activity[d.key] || 0;
    return h("div", { key: d.key, className: "act-col", title: d.key + ": " + v + " XP" },
      h("div", { className: "act-bar" },
        h("i", { style: { height: Math.max(v ? 8 : 3, v / max * 100) + "%" }, className: v ? "on" : "" })),
      h("span", null, d.label));
  }));
}

function ProfileScreen(props) {
  var s = props.s;
  var lv = VM.levelInfo(s.xp);
  var exportS = useState(""), exportText = exportS[0], setExportText = exportS[1];
  var msgS = useState(""), msg = msgS[0], setMsg = msgS[1];
  var pasteS = useState(""), pasteText = pasteS[0], setPasteText = pasteS[1];
  var confirmS = useState(false), confirmReset = confirmS[0], setConfirmReset = confirmS[1];
  var fileRef = useRef(null);
  var aS = useState(function () { return AUDIO.get(); }), au = aS[0], setAu = aS[1];
  useEffect(function () {
    return AUDIO.on("change", function () { setAu(AUDIO.get()); });
  }, []);
  var aSt = AUDIO.status();
  var known = VM.wordsKnown(s);
  var acc = s.stats.answers ? Math.round(s.stats.correct / s.stats.answers * 100) : 0;
  var achCount = ACH.filter(function (a) { return s.ach[a.id]; }).length;

  function doExport() {
    var text = VM.exportJson(s);
    setExportText(text);
    var dl = window.claude && window.claude.use ? window.claude.use("downloads") : null;
    if (!dl) {
      setMsg("Автоматическое сохранение здесь недоступно. Скопируй текст ниже и сохрани его в файл сам.");
      return;
    }
    dl.then(function (api) {
      return api.save({ filename: "hanzi-quest-progress.json", data: text });
    }).then(function () {
      setMsg("Файл передан на сохранение. Если загрузка не началась, скопируй текст ниже.");
    })["catch"](function (e) {
      setMsg(e && e.code === "declined"
        ? "Сохранение отменено. Текст доступен ниже."
        : "Сохранить файл не получилось. Скопируй текст ниже.");
    });
  }

  function copyExport() {
    if (!navigator.clipboard) {
      var ta0 = document.getElementById("export-ta");
      if (ta0) { ta0.focus(); ta0.select(); }
      setMsg("Не удалось скопировать автоматически. Текст выделен, нажми Ctrl+C.");
      return;
    }
    navigator.clipboard.writeText(exportText).then(function () {
      setMsg("Текст скопирован.");
    })["catch"](function () {
      var ta = document.getElementById("export-ta");
      if (ta) { ta.focus(); ta.select(); }
      setMsg("Не удалось скопировать автоматически. Текст выделен, нажми Ctrl+C.");
    });
  }

  function doImportText(text) {
    var r = VM.parseImport(text);
    if (!r.ok) { setMsg(r.error); return; }
    props.onImport(r.state);
    setMsg("Прогресс загружен: " + r.state.xp + " XP, слов начато " + VM.wordsLearned(r.state) + "."
      + (r.from < VM.STATE_VERSION
        ? " Файл старого формата (v" + r.from + ") преобразован в формат v" + VM.STATE_VERSION + "."
        : ""));
    setPasteText("");
  }

  function onFile(e) {
    var f = e.target.files && e.target.files[0];
    if (!f) return;
    if (f.size > 2e6) { setMsg("Файл слишком большой для файла прогресса."); return; }
    var fr = new FileReader();
    fr.onload = function () { doImportText(String(fr.result)); };
    fr.onerror = function () { setMsg("Не удалось прочитать файл."); };
    fr.readAsText(f);
    e.target.value = "";
  }

  return h("div", { className: "screen" },
    h(PageHead, { title: "Профиль", zh: "我" }),
    !props.storageOk && h("div", { className: "warn", role: "alert" },
      "Браузер не дал доступ к хранилищу. Прогресс останется только на время этой сессии. Экспортируй его, чтобы не потерять."),

    h("section", { className: "card level-card" },
      h("div", { className: "lv-badge zh", "aria-hidden": "true" }, lv.level),
      h("div", { className: "lv-main" },
        h("p", { className: "eyebrow" }, "Уровень игрока"),
        h("h2", null, lv.title),
        h(Bar, { value: lv.into, max: 100, tone: "jade", label: "Опыт до следующего уровня" }),
        h("p", { className: "small muted" },
          s.xp, " XP · до уровня ", lv.level + 1, " осталось ", lv.need - lv.into, " XP"))),

    h("section", { className: "stat-grid" },
      h("div", { className: "stat" },
        h("b", null, VM.currentStreak(s)), h("span", null, "дней подряд"),
        h("small", null, "рекорд: ", s.days.best)),
      h("div", { className: "stat" },
        h("b", null, VM.wordsLearned(s)), h("span", null, "слов начато"),
        h("small", null, "знаю: ", known)),
      h("div", { className: "stat" },
        h("b", null, acc, "%"), h("span", null, "верных ответов"),
        h("small", null, "всего: ", s.stats.answers)),
      h("div", { className: "stat" },
        h("b", null, s.stats.lessons), h("span", null, "уроков пройдено"),
        h("small", null, "испытаний: ", s.stats.challenges))),

    h("section", { className: "card" },
      h("h3", null, "Навыки"),
      h("p", { className: "small muted" },
        "Каждый навык слова проверяется отдельно. «Закреплено» означает три успешных повторения с интервалами."),
      h("ul", { className: "skill-sum" }, VM.SKILLS.map(function (k) {
        var ws = WORDS.filter(function (w) {
          var st = s.words[w.id];
          return st && st.sk[k.id] && st.sk[k.id].ok + st.sk[k.id].bad > 0;
        });
        var solid = ws.filter(function (w) { return s.words[w.id].sk[k.id].step >= 3; }).length;
        return h("li", { key: k.id },
          h("span", { className: "sk-name" }, k.title),
          h(Bar, { value: solid, max: Math.max(ws.length, 1), tone: "jade", label: "Закреплено: " + k.title }),
          h("span", { className: "small muted" },
            ws.length ? "проверено слов: " + ws.length + ", закреплено: " + solid : "пока не проверялось"));
      }))),

    h("section", { className: "card" },
      h("h3", null, "Активность за 14 дней"),
      h(ActivityStrip, { s: s }),
      h("p", { className: "small muted" }, "Лучшая серия верных ответов: ", s.bestStreak)),

    h("section", { className: "card" },
      h("h3", null, "Достижения ", h("span", { className: "muted small" }, achCount, " из ", ACH.length)),
      h("ul", { className: "ach-grid" }, ACH.map(function (a) {
        var got = s.ach[a.id];
        return h("li", { key: a.id, className: "ach" + (got ? " got" : "") },
          h("span", { className: "zh ach-zh", lang: "zh-Hans" }, got ? a.zh : "？"),
          h("b", null, a.title),
          h("span", { className: "small muted" }, a.desc),
          got && h("span", { className: "small ach-date" }, "Получено · +", ACH_BONUS_XP, " XP"));
      }))),

    h("section", { className: "card" },
      h("h3", null, "Настройки"),
      h("div", { className: "theme-set", role: "group", "aria-label": "Тема оформления" },
        [["system", "Как в системе", "sun"], ["light", "Светлая", "sun"], ["dark", "Тёмная", "moon"]].map(function (x) {
          var k = x[0], label = x[1], ic = x[2];
          return h("button", {
            key: k, type: "button",
            className: "btn btn-chip" + (props.theme === k ? " on" : ""),
            "aria-pressed": props.theme === k,
            onClick: function () { props.setTheme(k); }
          }, h(Icon, { n: ic, size: 16 }), " ", label);
        }))),

    h("section", { className: "card" },
      h("h3", null, "Озвучка"),
      h("p", { className: "small muted" },
        "Слова, примеры и предложения можно слушать. Голос берётся из браузера: на компьютере без китайского языка звук идёт из облака и требует интернета."),
      h("div", { className: "audio-grid" },
        h("button", {
          type: "button", className: "btn btn-chip" + (au.on ? " on" : ""),
          "aria-pressed": au.on,
          onClick: function () { AUDIO.set({ on: !au.on }); }
        }, h(Icon, { n: au.on ? "speaker" : "volume-x", size: 16 }), au.on ? " Включена" : " Выключена"),
        h("button", {
          type: "button", className: "btn btn-ghost", disabled: !aSt.ok,
          onClick: function () { AUDIO.speak(null, "你好！欢迎学习中文。", { rate: au.rate }); }
        }, "Проверить звук")),
      h("div", { className: "audio-grid" },
        h("span", { className: "small muted" }, "Скорость"),
        [0.7, 0.85, 1].map(function (r) {
          return h("button", {
            key: r, type: "button",
            className: "btn btn-chip" + (au.rate === r ? " on" : ""),
            "aria-pressed": au.rate === r,
            onClick: function () { AUDIO.set({ rate: r }); }
          }, String(r).replace(".", ","), "×");
        })),
      h("div", { className: "audio-grid" },
        h("label", { className: "sel" },
          h("span", { className: "sr" }, "Голос"),
          h("select", {
            value: AUDIO.voices().some(function (v) { return v.name === au.voice; }) ? au.voice : "",
            onChange: function (e) { AUDIO.set({ voice: e.target.value }); }
          },
            h("option", { value: "" }, "Встроенная озвучка"),
            AUDIO.voices().map(function (v) {
              return h("option", { key: v.name, value: v.name },
                v.name + (v.local ? " · офлайн" : " · онлайн"));
            }))),
        h("button", {
          type: "button", className: "btn btn-chip" + (au.auto ? " on" : ""),
          "aria-pressed": au.auto,
          onClick: function () { AUDIO.set({ auto: !au.auto }); }
        }, "Автоплей после ответа")),
      h("p", { className: "small" + (aSt.ok ? " muted" : ""), role: "status" },
        aSt.ok
          ? "Голос: " + aSt.voice + (aSt.online ? " · онлайн" : " · офлайн") +
            ". Клавиша R — повторить, Shift+R — медленно."
          : au.on
            ? "Китайский голос не найден. Установите китайский язык в системе или откройте сайт в Chrome или Edge с интернетом."
            : "Озвучка выключена.")),

    h("section", { className: "card" },
      h("h3", null, "Приложение"),
      h("p", { className: "small muted" },
        "Сайт можно установить на телефон или компьютер: он откроется в отдельном окне и после первого визита будет работать без интернета."),
      props.canInstall
        ? h("div", { className: "row-actions left" },
            h("button", {
              type: "button", className: "btn btn-primary",
              onClick: props.onInstall
            }, h(Icon, { n: "download", size: 18 }), " Установить приложение"))
        : h("p", { className: "small muted" },
            "В меню браузера выберите «Установить приложение» или «Добавить на главный экран». Установка доступна на https-адресе.")),

    h("section", { className: "card" },
      h("h3", null, "Прогресс: экспорт и импорт"),
      h("p", { className: "small muted" },
        "Прогресс хранится в браузере на этом устройстве. Хранилище может очиститься, поэтому периодически сохраняй копию. Между устройствами прогресс не переносится автоматически."),
      h("div", { className: "row-actions left" },
        h("button", { type: "button", className: "btn btn-primary", onClick: doExport }, h(Icon, { n: "download", size: 18 }), " Экспорт"),
        h("button", { type: "button", className: "btn btn-ghost", onClick: function () { fileRef.current && fileRef.current.click(); } }, h(Icon, { n: "upload", size: 18 }), " Импорт файла"),
        h("input", {
          ref: fileRef, type: "file", accept: ".json,application/json",
          onChange: onFile, style: { display: "none" }
        })),
      exportText && h("div", { className: "export-box" },
        h("textarea", {
          id: "export-ta", readOnly: true, rows: 6, value: exportText,
          onFocus: function (e) { e.target.select(); }
        }),
        h("button", { type: "button", className: "btn btn-ghost", onClick: copyExport }, "Скопировать текст")),
      h("label", { className: "small muted", htmlFor: "import-ta" }, "Вставить прогресс текстом"),
      h("textarea", {
        id: "import-ta", rows: 4, value: pasteText,
        placeholder: "Сюда можно вставить JSON из файла прогресса",
        onChange: function (e) { setPasteText(e.target.value); }
      }),
      h("div", { className: "row-actions left" },
        h("button", {
          type: "button", className: "btn btn-ghost", disabled: !pasteText.trim(),
          onClick: function () { doImportText(pasteText); }
        }, "Загрузить текст")),
      msg && h("p", { className: "small", role: "status" }, msg)),

    h("section", { className: "card danger" },
      h("h3", null, "Сброс прогресса"),
      !confirmReset
        ? h(Frag, null,
          h("p", { className: "small muted" }, "Удаляет все ответы, XP и достижения. Отменить это нельзя."),
          h("div", { className: "row-actions left" },
            h("button", {
              type: "button", className: "btn btn-ghost danger",
              onClick: function () { setConfirmReset(true); }
            }, h(Icon, { n: "trash", size: 18 }), " Сбросить прогресс")))
        : h(Frag, null,
          h("p", { className: "small" }, "Точно сбросить весь прогресс?"),
          h("div", { className: "row-actions left" },
            h("button", {
              type: "button", className: "btn btn-bad",
              onClick: function () {
                props.onReset();
                setConfirmReset(false);
                setExportText("");
                setMsg("Прогресс сброшен.");
              }
            }, "Да, сбросить"),
            h("button", { type: "button", className: "btn btn-ghost", onClick: function () { setConfirmReset(false); } }, "Отмена")))));
}

// ------------------------------------------------------------------ каркас
var TABS = [
  { id: "path", label: "Путь", icon: "path" },
  { id: "grimoire", label: "Гримуар", icon: "book" },
  { id: "academy", label: "Академия", icon: "academy" },
  { id: "challenges", label: "Испытания", icon: "swords" },
  { id: "profile", label: "Профиль", icon: "user" }
];

function tabFromHash() {
  var hh = (window.location.hash || "").replace("#", "");
  var ok = TABS.some(function (t) { return t.id === hh; });
  return ok ? hh : "path";
}

function App() {
  var sS = useState(loadState), s = sS[0], setS = sS[1];
  var tabS = useState(tabFromHash), tab = tabS[0], setTab = tabS[1];
  var secS = useState(null), sec = secS[0], setSec = secS[1];
  var overlayS = useState(null), overlay = overlayS[0], setOverlay = overlayS[1];
  var toastsS = useState([]), toasts = toastsS[0], setToasts = toastsS[1];
  var themeS = useState(readTheme), theme = themeS[0], setThemeState = themeS[1];
  var storeS = useState(storageProbe), storageOk = storeS[0];
  var installS = useState(false), canInstall = installS[0], setCanInstall = installS[1];
  var installRef = useRef(null);
  var levelS = useState(VM.firstReadyLevel()), levelId = levelS[0], setLevelId = levelS[1];
  var sRef = useRef(s);
  sRef.current = s;
  var doneRef = useRef(null);
  var toastId = useRef(0);

  var todayS = useState(VM.dayKey), today = todayS[0], setToday = todayS[1];
  useEffect(function () {
    var t = setInterval(function () { setToday(VM.dayKey()); }, 60000);
    return function () { clearInterval(t); };
  }, []);

  var rv = useMemo(function () { return VM.reviewSummary(s); }, [s, today]);

  useEffect(function () { saveState(s); }, [s]);
  useEffect(function () { window.scrollTo(0, 0); }, [tab, sec]);

  useEffect(function () {
    var el = document.documentElement;
    if (theme === "system") el.removeAttribute("data-theme");
    else el.setAttribute("data-theme", theme);
  }, [theme]);

  useEffect(function () {
    var onKey = function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      var k = e.key;
      if (k !== "r" && k !== "R" && k !== "к" && k !== "К") return;
      var t = e.target;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT")) return;
      if (AUDIO.replay(e.shiftKey)) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return function () { window.removeEventListener("keydown", onKey); };
  }, []);

  useEffect(function () {
    var onPrompt = function (e) {
      e.preventDefault();
      installRef.current = e;
      setCanInstall(true);
    };
    var onInstalled = function () {
      installRef.current = null;
      setCanInstall(false);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return function () {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  function installApp() {
    var ev = installRef.current;
    if (!ev) return;
    ev.prompt();
    if (ev.userChoice && ev.userChoice.then) {
      ev.userChoice.then(function () {
        installRef.current = null;
        setCanInstall(false);
      });
    }
  }

  function setTheme(t) {
    setThemeState(t);
    try { localStorage.setItem(VM.THEME_KEY, t); } catch (e) { }
  }

  useEffect(function () {
    var on = function () { setTab(tabFromHash()); };
    window.addEventListener("hashchange", on);
    return function () { window.removeEventListener("hashchange", on); };
  }, []);

  function go(id) {
    setSec(null);
    setTab(id);
    try { if (window.location.hash !== "#" + id) window.location.hash = id; } catch (e) { }
    window.scrollTo(0, 0);
  }

  var toast = useCallback(function (msg) {
    var id = ++toastId.current;
    setToasts(function (t) { return t.concat([{ id: id, msg: msg }]).slice(-3); });
    setTimeout(function () {
      setToasts(function (t) { return t.filter(function (x) { return x.id !== id; }); });
    }, 4200);
  }, []);

  var audioWarned = useRef(false);
  useEffect(function () {
    var warn = function () {
      if (audioWarned.current) return;
      audioWarned.current = true;
      toast("Не удалось воспроизвести запись. Нажмите на динамик ещё раз.");
    };
    var offErr = AUDIO.on("error", warn);
    var offNo = AUDIO.on("unavailable", warn);
    return function () { offErr(); offNo(); };
  }, [toast]);

  // новые достижения + новые пройденные уроки
  useEffect(function () {
    var fresh = ACH.filter(function (a) { return !s.ach[a.id] && a.test(s); });
    if (fresh.length) {
      var t = VM.dayKey();
      setS(function (prev) {
        var ach = {};
        for (var k in prev.ach) ach[k] = prev.ach[k];
        var xp = prev.xp;
        var activity = {};
        for (var a2 in prev.activity) activity[a2] = prev.activity[a2];
        fresh.forEach(function (a) {
          if (!ach[a.id]) {
            ach[a.id] = t;
            xp += ACH_BONUS_XP;
            activity[t] = (activity[t] || 0) + ACH_BONUS_XP;
          }
        });
        var n = {};
        for (var k2 in prev) n[k2] = prev[k2];
        n.ach = ach; n.xp = xp; n.activity = activity;
        return n;
      });
      fresh.forEach(function (a) {
        toast("Достижение: «" + a.title + "» · +" + ACH_BONUS_XP + " XP");
      });
    }

    var done = Object.keys(s.lessons).filter(function (id) { return s.lessons[id].done; });
    if (doneRef.current === null) { doneRef.current = done; return; }
    var added = done.filter(function (id) { return doneRef.current.indexOf(id) < 0; });
    if (!added.length) return;
    doneRef.current = done;
    added.forEach(function (id) {
      var l = LESSON_BY_ID[id];
      if (!l) return;
      var nx = VM.nextLessonId(s, l.level);
      if (nx && nx !== id) {
        var nl = LESSON_BY_ID[nx];
        toast("Урок " + l.n + " пройден. Открыт урок " + nl.n + ": " + nl.title);
      } else {
        toast("Урок " + l.n + " пройден.");
      }
    });
  }, [s, toast]);

  var commit = useCallback(function (info) {
    setS(function (prev) {
      if (info.markLearning) return VM.markSeen(prev, info.markLearning);
      return VM.applyAnswer(prev, info);
    });
  }, []);

  function setWord(id, patch) {
    setS(function (prev) {
      var w = {};
      for (var k in prev.words[id]) w[k] = prev.words[id][k];
      for (var p in patch) w[p] = patch[p];
      var words = {};
      for (var k2 in prev.words) words[k2] = prev.words[k2];
      words[id] = w;
      var n = {};
      for (var k3 in prev) n[k3] = prev[k3];
      n.words = words;
      return n;
    });
  }

  var completeLesson = useCallback(function (lessonId) {
    return function (r) {
      var cur = sRef.current;
      var first = !(cur.lessons[lessonId] && cur.lessons[lessonId].done);
      var bonus = (first ? XP_LESSON_BONUS : 0) + (r.perfect ? XP_PERFECT_BONUS : 0);
      var acc = r.total ? Math.round(r.firstOk / r.total * 100) : 0;
      var t = VM.dayKey();
      setS(function (prev) {
        var old = prev.lessons[lessonId] || { done: false, best: 0, runs: 0 };
        var lessons = {};
        for (var k in prev.lessons) lessons[k] = prev.lessons[k];
        lessons[lessonId] = { done: true, best: Math.max(old.best, acc), runs: old.runs + 1 };
        var stats = {};
        for (var k2 in prev.stats) stats[k2] = prev.stats[k2];
        stats.lessons += 1;
        stats.perfect += r.perfect ? 1 : 0;
        var activity = prev.activity;
        if (bonus) {
          activity = {};
          for (var k3 in prev.activity) activity[k3] = prev.activity[k3];
          activity[t] = (activity[t] || 0) + bonus;
        }
        var n = {};
        for (var k4 in prev) n[k4] = prev[k4];
        n.xp = prev.xp + bonus;
        n.lessons = lessons; n.stats = stats; n.activity = activity;
        return n;
      });
      return bonus;
    };
  }, []);

  var completeChallenge = useCallback(function (id) {
    return function (r) {
      var bonus = id === "blitz" ? 0 : XP_CHALLENGE_BONUS;
      var score = id === "blitz" ? r.correct : (r.total ? Math.round(r.firstOk / r.total * 100) : 0);
      var t = VM.dayKey();
      setS(function (prev) {
        var old = prev.ch[id] || { runs: 0, best: 0 };
        var ch = {};
        for (var k in prev.ch) ch[k] = prev.ch[k];
        ch[id] = { runs: old.runs + 1, best: Math.max(old.best, score) };
        var stats = {};
        for (var k2 in prev.stats) stats[k2] = prev.stats[k2];
        stats.challenges += 1;
        var activity = prev.activity;
        if (bonus) {
          activity = {};
          for (var k3 in prev.activity) activity[k3] = prev.activity[k3];
          activity[t] = (activity[t] || 0) + bonus;
        }
        var n = {};
        for (var k4 in prev) n[k4] = prev[k4];
        n.xp = prev.xp + bonus;
        n.ch = ch; n.stats = stats; n.activity = activity;
        return n;
      });
      return bonus;
    };
  }, []);

  function startLesson(lessonId) {
    if (!VM.lessonUnlocked(sRef.current, lessonId)) {
      toast("Сначала пройди предыдущий урок.");
      return;
    }
    setOverlay({ type: "lesson", lessonId: lessonId, run: Date.now() });
  }

  function startChallenge(id) {
    var qs = VM.challengeQuestions(id, sRef.current);
    if (!qs.length) { toast("Для этого режима пока не хватает слов."); return; }
    setOverlay({ type: "challenge", id: id, qs: qs, run: Date.now() });
  }

  function closeOverlay() {
    setOverlay(null);
    window.scrollTo(0, 0);
  }

  function academyOpen(id) {
    setS(function (prev) {
      if (prev.academy[id]) return prev;
      var academy = {};
      for (var k in prev.academy) academy[k] = prev.academy[k];
      academy[id] = true;
      var n = {};
      for (var k2 in prev) n[k2] = prev[k2];
      n.academy = academy;
      return n;
    });
  }

  if (overlay && overlay.type === "lesson") {
    return h(Frag, null,
      h(LessonFlow, {
        key: overlay.run,
        lessonId: overlay.lessonId,
        state: s,
        onCommit: commit,
        onComplete: completeLesson(overlay.lessonId),
        onExit: closeOverlay
      }),
      h(Toasts, { toasts: toasts }));
  }

  if (overlay && overlay.type === "challenge") {
    var ch = VM.ALL_MODES.filter(function (c) { return c.id === overlay.id; })[0];
    return h(Frag, null,
      h(Runner, {
        key: overlay.run,
        title: ch.title,
        questions: overlay.qs,
        mode: overlay.id,
        blitz: overlay.id === "blitz",
        onCommit: commit,
        onComplete: completeChallenge(overlay.id),
        onExit: closeOverlay,
        onAgain: function () {
          var qs = VM.challengeQuestions(overlay.id, sRef.current);
          if (qs.length) setOverlay({ type: "challenge", id: overlay.id, qs: qs, run: Date.now() });
          else closeOverlay();
        },
        againLabel: "Ещё раз",
        backLabel: "К испытаниям"
      }),
      h(Toasts, { toasts: toasts }));
  }

  return h("div", { className: "app" },
    h("aside", { className: "side" },
      h("div", { className: "brand" },
        h("span", { className: "seal zh", "aria-hidden": "true" }, "学"),
        h("span", { className: "brand-tx" }, "HANZI QUEST")),
      h("nav", { "aria-label": "Основная навигация", className: "nav" }, TABS.map(function (t) {
        return h("button", {
          key: t.id, type: "button",
          className: "nav-b" + (tab === t.id ? " on" : ""),
          "aria-current": tab === t.id ? "page" : void 0,
          onClick: function () { go(t.id); }
        },
          h(Icon, { n: t.icon, size: 22 }),
          h("span", null, t.label),
          t.id === "challenges" && rv.dueWords > 0 && h("i", {
            className: "badge", "aria-label": "Ждут повторения: " + rv.dueWords
          }, rv.dueWords));
      })),
      h("p", { className: "side-note" }, "HSK 1–2 · ", WORDS.length, " слов. Прогресс хранится в этом браузере.")),

    h("main", { className: "main", id: "main" },
      h("div", { className: "mobile-brand" },
        h("span", { className: "seal zh", "aria-hidden": "true" }, "学"),
        h("span", { className: "brand-tx" }, "HANZI QUEST")),
      tab === "path" && h(PathScreen, {
        s: s, startLesson: startLesson, toast: toast, rv: rv,
        startReview: startChallenge, levelId: levelId, setLevelId: setLevelId
      }),
      tab === "grimoire" && h(Grimoire, { s: s, setWord: setWord }),
      tab === "academy" && h(Academy, { s: s, sec: sec, setSec: setSec, openSection: academyOpen }),
      tab === "challenges" && h(ChallengesScreen, {
        s: s, rv: rv, startChallenge: startChallenge,
        goPath: function () { go("path"); }
      }),
      tab === "profile" && h(ProfileScreen, {
        s: s, theme: theme, setTheme: setTheme, storageOk: storageOk,
        canInstall: canInstall, onInstall: installApp,
        onImport: function (ns) { setS(ns); toast("Прогресс загружен."); },
        onReset: function () { setS(VM.freshState()); toast("Прогресс сброшен."); }
      })),

    h("nav", { className: "tabbar", "aria-label": "Основная навигация (телефон)" },
      h("div", { className: "tabbar-in" }, TABS.map(function (t) {
        return h("button", {
          key: t.id, type: "button",
          className: "tab-b" + (tab === t.id ? " on" : ""),
          "aria-current": tab === t.id ? "page" : void 0,
          onClick: function () { go(t.id); }
        },
          h(Icon, { n: t.icon, size: 22 }),
          h("span", null, t.label),
          t.id === "challenges" && rv.dueWords > 0 && h("i", {
            className: "badge", "aria-label": "Ждут повторения: " + rv.dueWords
          }, rv.dueWords));
      }))),
    h(Toasts, { toasts: toasts }));
}

ReactDOM.createRoot(document.getElementById("root")).render(h(App, null));
