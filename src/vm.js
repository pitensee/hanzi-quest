/* ==HQ:VM-START==
   HANZI QUEST — чистая логика. Ни React, ни DOM: файл исполняется и в браузере,
   и в tools/selftest.mjs. Всё, что зависит от словника, приходит из buildCatalog(). */
var HQ = (function () {
  "use strict";

  // ---------------------------------------------------------------- константы
  var STORE_KEY = "hanzi-quest:v1";
  var BACKUP_KEY = "hanzi-quest:backup-v1";
  var THEME_KEY = "hq-theme";
  var STATE_VERSION = 3;
  var SRS_INTERVALS = [0, 1, 3, 7, 14, 30];
  var REVIEW_LIMIT = 12;
  var XP_FIRST = 10;
  var XP_RETRY = 5;
  var XP_LESSON_BONUS = 20;
  var XP_PERFECT_BONUS = 10;
  var XP_CHALLENGE_BONUS = 10;
  var ACH_BONUS_XP = 15;
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  // Идентификаторы демо-версии (v2). Нужны только для переноса прогресса:
  // в v3 ключ слова — сам иероглиф.
  var LEGACY_IDS = {
    "有点儿": "有一点儿",
    "你": "ni", "我": "wo", "叫": "jiao", "什么": "shenme", "名字": "mingzi",
    "认识": "renshi", "高兴": "gaoxing", "很": "hen", "谢谢": "xiexie",
    "再见": "zaijian", "你好": "nihao", "妈妈": "mama", "爸爸": "baba",
    "水": "shui", "茶": "cha", "喝": "he", "吃": "chi", "大": "da",
    "小": "xiao", "好": "hao", "人": "ren", "中国": "zhongguo"
  };

  // ---------------------------------------------------------------- утилиты
  function parseSyl(s) {
    var tone = 5, base = "";
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      var m = TONE_MAP[ch];
      if (m) { base += m[0]; tone = m[1]; } else base += ch;
    }
    return { base: base, tone: tone };
  }

  function applyTone(base, tone) {
    if (tone === 5) return base;
    var low = base.toLowerCase();
    var idx = -1;
    if (low.indexOf("a") >= 0) idx = low.indexOf("a");
    else if (low.indexOf("e") >= 0) idx = low.indexOf("e");
    else if (low.indexOf("ou") >= 0) idx = low.indexOf("o");
    else for (var i = low.length - 1; i >= 0; i--) {
      if ("aeiou\u00fc".indexOf(low[i]) >= 0) { idx = i; break; }
    }
    if (idx < 0) return base;
    var mark = MARKS[low[idx]][tone - 1];
    var isUp = base[idx] !== base[idx].toLowerCase();
    return base.slice(0, idx) + (isUp ? mark.toUpperCase() : mark) + base.slice(idx + 1);
  }

  function sylsOf(py) { return String(py || "").split(" ").filter(Boolean); }

  function toneName(t) {
    return t === 5 ? "\u041d\u0435\u0439\u0442\u0440\u0430\u043b\u044c\u043d\u044b\u0439"
      : TONE_INFO[t].name.replace(" \u0442\u043e\u043d", "");
  }

  function shortRu(w) { return String(w.ru).split(";")[0].trim(); }

  function normText(s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  function shuffle(a) {
    var r = a.slice();
    for (var i = r.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = r[i]; r[i] = r[j]; r[j] = t;
    }
    return r;
  }

  function pick(a, n) { return shuffle(a).slice(0, n); }

  function pad2(n) { return String(n).padStart(2, "0"); }

  function dayKey(d) {
    d = d || new Date();
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }

  function prevDayKey() {
    var d = new Date();
    d.setDate(d.getDate() - 1);
    return dayKey(d);
  }

  function addDays(key, n) {
    var p = key.split("-").map(Number);
    return dayKey(new Date(p[0], p[1] - 1, p[2] + n));
  }

  function fmtDate(key) { return key ? key.slice(8, 10) + "." + key.slice(5, 7) : ""; }

  function toInt(x, max) {
    x = Math.floor(Number(x));
    return isFinite(x) && x >= 0 ? Math.min(x, max || 1e9) : 0;
  }

  function isObj(o) { return o && typeof o === "object" && !Array.isArray(o); }
  function goodDate(d) { return typeof d === "string" && DATE_RE.test(d); }

  function levelInfo(xp) {
    var level = Math.floor(xp / 100) + 1;
    return {
      level: level,
      into: xp % 100,
      need: 100,
      title: LEVEL_TITLES[Math.min(level - 1, LEVEL_TITLES.length - 1)]
    };
  }

  function plWords(n) {
    var m10 = n % 10, m100 = n % 100;
    return n + (m10 === 1 && m100 !== 11 ? " \u0441\u043b\u043e\u0432\u043e"
      : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? " \u0441\u043b\u043e\u0432\u0430"
        : " \u0441\u043b\u043e\u0432");
  }

  function plLessons(n) {
    var m10 = n % 10, m100 = n % 100;
    return n + (m10 === 1 && m100 !== 11 ? " \u0443\u0440\u043e\u043a"
      : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? " \u0443\u0440\u043e\u043a\u0430"
        : " \u0443\u0440\u043e\u043a\u043e\u0432");
  }

  function confLabel(c) {
    return c === null ? "\u043d\u0435 \u043e\u0446\u0435\u043d\u0435\u043d\u0430"
      : c < 30 ? "\u043d\u0438\u0437\u043a\u0430\u044f"
        : c < 70 ? "\u0441\u0440\u0435\u0434\u043d\u044f\u044f" : "\u0432\u044b\u0441\u043e\u043a\u0430\u044f";
  }

  function hashStr(s) {
    var x = 0;
    for (var i = 0; i < s.length; i++) x = (x * 31 + s.charCodeAt(i)) & 0x7fffffff;
    return x;
  }

  function hanziLen(s) { return Array.from(String(s || "")).length; }

  // ---------------------------------------------------------------- каталог
  function buildCatalog(data) {
    var rawLevels = (data && data.levels) || [];
    var rawWords = (data && data.words) || [];
    var rawSections = (data && data.sections) || [];

    var words = rawWords.map(function (w) {
      return {
        id: w.id, zh: w.zh, py: w.py, ru: w.ru, pos: w.pos || "",
        cat: w.cat || "—", level: w.level || "hsk1",
        parts: w.parts || PARTS[w.zh] || "", note: w.note || "",
        sandhi: !!w.sandhi,
        ex: w.ex || { zh: "", py: "", ru: "" },
        lesson: w.lesson || null
      };
    });

    var wordById = {}, wordByZh = {};
    words.forEach(function (w) {
      wordById[w.id] = w;
      if (!wordByZh[w.zh]) wordByZh[w.zh] = w;
    });

    var sections = [], lessons = [], lessonById = {};

    rawSections.forEach(function (sec) {
      var levelId = sec.level || "hsk1";
      var sLessons = [];
      (sec.lessons || []).forEach(function (l) {
        var lesson = {
          id: l.id, n: l.n, title: l.title, zh: l.zh || "",
          level: levelId, section: sec.id,
          words: (l.words || []).filter(function (id) { return !!wordById[id]; }),
          sentences: (l.sentences || []).slice()
        };
        lessons.push(lesson);
        sLessons.push(lesson);
        lessonById[lesson.id] = lesson;
      });
      sections.push({ id: sec.id, level: levelId, title: sec.title, zh: sec.zh || "", lessons: sLessons });
    });

    var levels = rawLevels.map(function (l) {
      var lv = {
        id: l.id, n: l.n, title: l.title, zh: l.zh || "",
        state: l.state || "ready", blurb: l.blurb || ""
      };
      lv.lessons = lessons.filter(function (x) { return x.level === lv.id; });
      lv.words = words.filter(function (w) { return w.level === lv.id; });
      lv.wordCount = lv.words.length;
      return lv;
    });

    var levelById = {};
    levels.forEach(function (l) { levelById[l.id] = l; });

    // порядок уроков внутри уровня + глобальный индекс
    var lessonsOfLevel = {};
    levels.forEach(function (l) {
      lessonsOfLevel[l.id] = l.lessons;
      l.lessons.forEach(function (lesson, i) { lesson.index = i; });
    });

    var wordsOfLesson = {};
    lessons.forEach(function (lesson) {
      wordsOfLesson[lesson.id] = lesson.words.map(function (id) { return wordById[id]; });
    });

    var categoriesOfLevel = {};
    words.forEach(function (w) {
      var list = categoriesOfLevel[w.level] || (categoriesOfLevel[w.level] = []);
      if (list.indexOf(w.cat) < 0) list.push(w.cat);
    });

    // предложения и пропуски, выведенные из них
    var sentenceById = {}, clozesByWord = {}, buildsByWord = {}, allSentences = [], allClozes = [];
    sections.forEach(function (sec) {
      sec.lessons.forEach(function (lesson) {
        var wset = {};
        lesson.words.forEach(function (id) { wset[id] = true; });
        lesson.sentences.forEach(function (sn) {
          sentenceById[sn.id] = { sn: sn, lesson: lesson };
          allSentences.push({ sn: sn, lesson: lesson });
          sn.toks.forEach(function (t) {
            var w = wordByZh[t[0]];
            if (!w) return;
            var arr = buildsByWord[w.id] || (buildsByWord[w.id] = []);
            arr.push({ sn: sn, lesson: lesson });
          });
          var cl = clozeForSentence(sn, lesson, wordByZh);
          if (cl) {
            allClozes.push(cl);
            cl.words.forEach(function (id) {
              var arr = clozesByWord[id] || (clozesByWord[id] = []);
              arr.push(cl);
            });
          }
        });
      });
    });

    var chars = {};
    words.forEach(function (w) {
      Array.from(w.zh).forEach(function (c) { chars[c] = true; });
    });

    return {
      levels: levels, levelById: levelById,
      sections: sections, lessons: lessons, lessonById: lessonById,
      lessonsOfLevel: lessonsOfLevel,
      words: words, wordById: wordById, wordByZh: wordByZh,
      wordsOfLesson: wordsOfLesson,
      categoriesOfLevel: categoriesOfLevel,
      sentenceById: sentenceById, buildsByWord: buildsByWord, clozesByWord: clozesByWord,
      allSentences: allSentences, allClozes: allClozes,
      chars: chars,
      dataVersion: (data && data.version) || "",
      source: (data && data.source) || ""
    };
  }

  function clozeForSentence(sn, lesson, wordByZh) {
    var wset = {};
    lesson.words.forEach(function (id) { wset[id] = true; });
    var cands = [];
    sn.toks.forEach(function (t, i) {
      var w = wordByZh[t[0]];
      if (w && wset[w.id]) cands.push({ i: i, id: w.id });
    });
    if (!cands.length) return null;
    var chosen = cands[hashStr(sn.id) % cands.length];
    var before = sn.toks.slice(0, chosen.i).map(function (t) { return t[0]; }).join("");
    var after = sn.toks.slice(chosen.i + 1).map(function (t) { return t[0]; }).join("");
    var opts = [chosen.id].concat(pick(lesson.words.filter(function (id) { return id !== chosen.id; }), 3));
    if (opts.length < 4) return null;
    return { id: "cl-" + sn.id, parts: [before, after], ru: sn.ru, ans: chosen.id, opts: opts, words: [chosen.id] };
  }

  // ---------------------------------------------------------------- вопросы
  function distractorPool(pool, allWords) {
    return pool && pool.length >= 4 ? pool : allWords;
  }

  function qZhRu(w, pool, allWords) {
    var wrong = pick(distractorPool(pool, allWords).filter(function (x) {
      return x.id !== w.id && shortRu(x) !== shortRu(w);
    }), 3);
    return {
      kind: "choice", id: "zr-" + w.id,
      prompt: "\u0412\u044b\u0431\u0435\u0440\u0438 \u043f\u0435\u0440\u0435\u0432\u043e\u0434",
      big: w.zh, sub: w.py,
      opts: shuffle([w].concat(wrong)).map(function (o) { return { id: o.id, label: o.ru }; }),
      answer: w.id, words: [w.id],
      track: [{ id: w.id, skill: "tr" }]
    };
  }

  function qRuZh(w, pool, allWords) {
    var wrong = pick(distractorPool(pool, allWords).filter(function (x) {
      return x.id !== w.id && x.zh !== w.zh;
    }), 3);
    return {
      kind: "choice", id: "rz-" + w.id,
      prompt: "\u0412\u044b\u0431\u0435\u0440\u0438 \u0438\u0435\u0440\u043e\u0433\u043b\u0438\u0444",
      bigRu: w.ru,
      opts: shuffle([w].concat(wrong)).map(function (o) { return { id: o.id, label: o.zh, py: o.py }; }),
      answer: w.id, words: [w.id],
      track: [{ id: w.id, skill: "zh" }]
    };
  }

  function qPinyin(w) {
    var syls = sylsOf(w.py).map(parseSyl);
    var variants = {};
    variants[w.py] = true;
    var size = 1, guard = 0;
    while (size < 4 && guard++ < 80) {
      var idx = Math.floor(Math.random() * syls.length);
      var nt = 1 + Math.floor(Math.random() * 5);
      var v = syls.map(function (s, i) {
        return applyTone(s.base, i === idx ? nt : s.tone);
      }).join(" ");
      if (!variants[v]) { variants[v] = true; size++; }
    }
    return {
      kind: "choice", id: "py-" + w.id,
      prompt: "\u0412\u044b\u0431\u0435\u0440\u0438 \u043f\u0438\u043d\u044c\u0438\u043d\u044c \u0441 \u0442\u043e\u043d\u0430\u043c\u0438",
      big: w.zh, subRu: w.ru, tone: true,
      opts: shuffle(Object.keys(variants)).map(function (p) { return { id: p, label: p, pyLabel: true }; }),
      answer: w.py, words: [w.id],
      track: [{ id: w.id, skill: "py" }]
    };
  }

  function toneable(w) {
    return hanziLen(w.zh) === sylsOf(w.py).length;
  }

  // Тон на слух можно спрашивать только там, где произношение совпадает с записью:
  // 不 перед четвёртым тоном, 一 и два третьих тона подряд меняют тон (sandhi).
  function toneSafe(w) {
    if (!toneable(w)) return false;
    var syls = sylsOf(w.py);
    var chars = Array.from(w.zh);
    var tones = syls.map(function (s) { return parseSyl(s).tone; });
    for (var i = 0; i < chars.length; i++) {
      var next = i + 1 < tones.length ? tones[i + 1] : null;
      if (chars[i] === "不" && next === 4) return false;
      if (chars[i] === "一" && next !== null) return false;
      if (tones[i] === 3 && next === 3) return false;
    }
    return true;
  }

  function qTone(w, idx) {
    var syls = sylsOf(w.py);
    var i = idx != null ? idx : Math.floor(Math.random() * syls.length);
    var sp = parseSyl(syls[i]);
    var chars = Array.from(w.zh);
    return {
      kind: "choice", id: "tn-" + w.id + "-" + i,
      prompt: "\u041a\u0430\u043a\u043e\u0439 \u0442\u043e\u043d \u0443 \u044d\u0442\u043e\u0433\u043e \u0437\u043d\u0430\u043a\u0430?",
      big: chars[i] || w.zh,
      subRu: "\u0441\u043b\u043e\u0433 \u00ab" + sp.base + "\u00bb \u0432 \u0441\u043b\u043e\u0432\u0435 " + w.zh + " (" + shortRu(w) + ")",
      layout: "tones", tone: true,
      opts: [1, 2, 3, 4, 5].map(function (t) { return { id: String(t), label: toneName(t), tone: t }; }),
      answer: String(sp.tone), words: [w.id],
      track: [{ id: w.id, skill: "tone" }]
    };
  }

  function qCloze(c, wordById) {
    return {
      kind: "choice", id: c.id,
      prompt: "\u0412\u0441\u0442\u0430\u0432\u044c \u043f\u0440\u043e\u043f\u0443\u0449\u0435\u043d\u043d\u043e\u0435 \u0441\u043b\u043e\u0432\u043e",
      cloze: { parts: c.parts, ru: c.ru },
      opts: shuffle(c.opts).map(function (id) {
        var w = wordById[id];
        return { id: id, label: w.zh, py: w.py };
      }),
      answer: c.ans, words: c.words,
      track: [{ id: c.ans, skill: "sent" }]
    };
  }

  function qBuild(sn, lesson, wordById, wordByZh) {
    var used = {};
    var bank = sn.toks.map(function (t, i) {
      used[t[0]] = true;
      return { k: "b" + i, zh: t[0], py: t[1] };
    });
    var extras = 0;
    (sn.extra || []).forEach(function (t) {
      bank.push({ k: "x" + extras, zh: t[0], py: t[1] });
      extras++;
    });
    if (extras < 2 && lesson) {
      lesson.words.forEach(function (id) {
        if (extras >= 2) return;
        var w = wordById[id];
        if (!w || used[w.zh]) return;
        if (sn.toks.some(function (t) { return t[0] === w.zh; })) return;
        used[w.zh] = true;
        bank.push({ k: "x" + extras, zh: w.zh, py: w.py });
        extras++;
      });
    }
    var track = [];
    sn.toks.forEach(function (t) {
      var w = wordByZh[t[0]];
      if (w && lesson && lesson.words.indexOf(w.id) >= 0 && !track.some(function (x) { return x.id === w.id; })) {
        track.push({ id: w.id, skill: "sent" });
      }
    });
    return {
      kind: "build", id: "bd-" + sn.id, taskKey: "bd-" + sn.id,
      prompt: "\u0421\u043e\u0441\u0442\u0430\u0432\u044c \u043f\u0440\u0435\u0434\u043b\u043e\u0436\u0435\u043d\u0438\u0435",
      ru: sn.ru, end: sn.end || "\u3002",
      target: sn.toks.map(function (t) { return t[0]; }),
      bank: shuffle(bank),
      words: track.map(function (t) { return t.id; }),
      track: track
    };
  }

  function qMatch(ids, wordById, id) {
    var ws = ids.map(function (i) { return wordById[i]; }).filter(Boolean);
    return {
      kind: "match", id: id || "mt-" + ids.join("-"),
      prompt: "\u0421\u043e\u0435\u0434\u0438\u043d\u0438 \u0441\u043b\u043e\u0432\u043e \u0438 \u043f\u0435\u0440\u0435\u0432\u043e\u0434",
      left: shuffle(ws.map(function (w) { return { id: w.id, label: w.zh, py: w.py }; })),
      right: shuffle(ws.map(function (w) { return { id: w.id, label: shortRu(w) }; })),
      words: ws.map(function (w) { return w.id; })
    };
  }

  // ---------------------------------------------------------------- на слух
  function listenAudio(w) { return { key: "w:" + w.id, text: w.zh }; }

  function qListenRu(w, pool, allWords) {
    var wrong = pick(distractorPool(pool, allWords).filter(function (x) {
      return x.id !== w.id && shortRu(x) !== shortRu(w);
    }), 3);
    return {
      kind: "choice", id: "lr-" + w.id,
      prompt: "\u0427\u0442\u043e \u0442\u044b \u0443\u0441\u043b\u044b\u0448\u0430\u043b?",
      audio: listenAudio(w),
      opts: shuffle([w].concat(wrong)).map(function (o) { return { id: o.id, label: o.ru }; }),
      answer: w.id, words: [w.id],
      track: [{ id: w.id, skill: "lis" }]
    };
  }

  function qListenZh(w, pool, allWords) {
    var wrong = pick(distractorPool(pool, allWords).filter(function (x) {
      return x.id !== w.id && x.zh !== w.zh;
    }), 3);
    return {
      kind: "choice", id: "lz-" + w.id,
      prompt: "\u041d\u0430\u0439\u0434\u0438 \u0443\u0441\u043b\u044b\u0448\u0430\u043d\u043d\u044b\u0435 \u0438\u0435\u0440\u043e\u0433\u043b\u0438\u0444\u044b",
      audio: listenAudio(w),
      opts: shuffle([w].concat(wrong)).map(function (o) { return { id: o.id, label: o.zh, py: o.py }; }),
      answer: w.id, answerZh: true, hideOptPy: true, words: [w.id],
      track: [{ id: w.id, skill: "lis" }]
    };
  }

  function qListenTone(w, idx) {
    var syls = sylsOf(w.py);
    var i = idx != null ? idx : Math.floor(Math.random() * syls.length);
    var sp = parseSyl(syls[i]);
    return {
      kind: "choice", id: "lt-" + w.id + "-" + i,
      prompt: syls.length === 1 ? "\u041a\u0430\u043a\u043e\u0439 \u0442\u043e\u043d \u0443 \u0441\u043b\u043e\u0433\u0430?"
        : "\u041a\u0430\u043a\u043e\u0439 \u0442\u043e\u043d \u0443 \u0441\u043b\u043e\u0433\u0430 " + (i + 1) + " \u0438\u0437 " + syls.length + "?",
      audio: listenAudio(w),
      big: w.zh, layout: "tones", tone: true,
      opts: [1, 2, 3, 4, 5].map(function (t) {
        return { id: String(t), label: toneName(t), tone: t };
      }),
      answer: String(sp.tone), words: [w.id],
      track: [{ id: w.id, skill: "lis" }]
    };
  }

  function qListenSentence(sn, lesson, wordById, wordByZh) {
    var q = qBuild(sn, lesson, wordById, wordByZh);
    var track = [];
    sn.toks.forEach(function (t) {
      var w = wordByZh[t[0]];
      if (!w || !lesson || lesson.words.indexOf(w.id) < 0) return;
      if (track.some(function (x) { return x.id === w.id; })) return;
      track.push({ id: w.id, skill: "lis" });
    });
    q.id = "ls-" + sn.id;
    q.prompt = "\u0421\u043e\u0431\u0435\u0440\u0438 \u043f\u0440\u0435\u0434\u043b\u043e\u0436\u0435\u043d\u0438\u0435 \u043d\u0430 \u0441\u043b\u0443\u0445";
    q.audio = {
      key: "s:" + sn.id,
      text: sn.toks.map(function (t) { return t[0]; }).join("") + (sn.end || "\u3002")
    };
    q.track = track;
    return q;
  }

  // ---------------------------------------------------------------- SRS
  function newSkill() { return { ok: 0, bad: 0, step: 0, last: "", due: "" }; }
  function newWord() { return { status: "new", ok: 0, bad: 0, saved: false, seen: false, manual: null, sk: {} }; }

  function srsUpdate(sk, ok, today) {
    var n = {};
    var src = sk || newSkill();
    for (var k in src) n[k] = src[k];
    if (ok) {
      n.ok += 1;
      if (!n.due || n.due <= today) {
        n.step = Math.min(5, n.step + 1);
        n.due = addDays(today, SRS_INTERVALS[n.step]);
      }
    } else {
      n.bad += 1;
      n.step = Math.max(0, n.step - 2);
      n.due = addDays(today, Math.max(1, SRS_INTERVALS[n.step]));
    }
    n.last = today;
    return n;
  }

  function wordSkills(w) {
    return SKILL_IDS.filter(function (k) { return w.sk && w.sk[k] && w.sk[k].ok + w.sk[k].bad > 0; });
  }

  function masteredSkills(w) {
    return SKILL_IDS.filter(function (k) { return w.sk && w.sk[k] && w.sk[k].step >= 3; }).length;
  }

  function autoStatus(w) {
    if (masteredSkills(w) >= 2) return "known";
    if (w.seen || w.ok > 0 || w.bad > 0 || wordSkills(w).length) return "learning";
    return "new";
  }

  function effStatus(w) { return w.manual || w.status; }
  function wordLegacy(w) { return w.ok > 0 && wordSkills(w).length === 0; }

  function wordDue(w, today) {
    var ds = wordSkills(w).map(function (k) { return w.sk[k].due; }).filter(Boolean).sort();
    if (ds.length) return ds[0];
    return wordLegacy(w) ? today : "";
  }

  function wordLast(w) {
    var ls = wordSkills(w).map(function (k) { return w.sk[k].last; }).filter(Boolean).sort();
    return ls.length ? ls[ls.length - 1] : "";
  }

  function confidence(w) {
    var t = wordSkills(w);
    if (!t.length) return null;
    var sum = t.reduce(function (a, k) { return a + Math.min(5, w.sk[k].step) / 5; }, 0);
    return Math.round(sum / t.length * 100);
  }

  // ---------------------------------------------------------------- состояние
  function buildVM(rawData) {
    var CAT = buildCatalog(rawData || {});
    var allWords = CAT.words;
    var wordById = CAT.wordById;
    var wordByZh = CAT.wordByZh;

    function lessonsDone(s) {
      return CAT.lessons.filter(function (l) { return s.lessons[l.id] && s.lessons[l.id].done; }).length;
    }

    function lessonsDoneOfLevel(s, levelId) {
      var list = CAT.lessonsOfLevel[levelId] || [];
      return list.filter(function (l) { return s.lessons[l.id] && s.lessons[l.id].done; }).length;
    }

    function levelComplete(s, levelId) {
      var list = CAT.lessonsOfLevel[levelId] || [];
      return list.length > 0 && list.every(function (l) { return s.lessons[l.id] && s.lessons[l.id].done; });
    }

    function levelProgress(s, levelId) {
      var list = CAT.lessonsOfLevel[levelId] || [];
      var done = lessonsDoneOfLevel(s, levelId);
      return { done: done, total: list.length, pct: list.length ? Math.round(done / list.length * 100) : 0 };
    }

    function lessonUnlocked(s, lessonId) {
      var lesson = CAT.lessonById[lessonId];
      if (!lesson) return false;
      var lv = CAT.levelById[lesson.level];
      if (!lv || lv.state !== "ready") return false;
      var list = CAT.lessonsOfLevel[lesson.level] || [];
      var idx = list.findIndex(function (x) { return x.id === lessonId; });
      if (idx <= 0) return true;
      var prev = list[idx - 1];
      return !!(s.lessons[prev.id] && s.lessons[prev.id].done);
    }

    function nextLessonId(s, levelId) {
      var id = levelId || firstReadyLevel();
      var list = CAT.lessonsOfLevel[id] || [];
      for (var i = 0; i < list.length; i++) {
        if (!(s.lessons[list[i].id] && s.lessons[list[i].id].done)) return list[i].id;
      }
      return null;
    }

    function firstReadyLevel() {
      for (var i = 0; i < CAT.levels.length; i++) {
        if (CAT.levels[i].state === "ready") return CAT.levels[i].id;
      }
      return CAT.levels.length ? CAT.levels[0].id : "hsk1";
    }

    function freshState() {
      var words = {};
      allWords.forEach(function (w) { words[w.id] = newWord(); });
      return {
        v: STATE_VERSION,
        xp: 0,
        words: words,
        lessons: {},
        bestStreak: 0,
        days: { last: "", streak: 0, best: 0 },
        stats: { answers: 0, correct: 0, lessons: 0, challenges: 0, toneOk: 0, listenOk: 0, perfect: 0 },
        ach: {},
        academy: {},
        mistakes: {},
        mistakeSk: {},
        taskErrors: {},
        ch: {},
        activity: {}
      };
    }

    function sanitizeWord(w) {
      var r = newWord();
      if (!isObj(w)) return r;
      r.ok = toInt(w.ok, 1e5);
      r.bad = toInt(w.bad, 1e5);
      r.saved = w.saved === true;
      r.manual = ["new", "learning", "known"].indexOf(w.manual) >= 0 ? w.manual : null;
      if (isObj(w.sk)) {
        SKILL_IDS.forEach(function (k) {
          var v = w.sk[k];
          if (!isObj(v)) return;
          var o = {
            ok: toInt(v.ok, 1e5), bad: toInt(v.bad, 1e5),
            step: Math.min(5, toInt(v.step, 5)),
            last: goodDate(v.last) ? v.last : "",
            due: goodDate(v.due) ? v.due : ""
          };
          if (o.ok + o.bad > 0) r.sk[k] = o;
        });
      }
      r.seen = w.seen === true || w.status === "learning" || w.status === "known" || r.ok > 0 || r.bad > 0;
      r.status = autoStatus(r);
      return r;
    }

    function sanitize(raw) {
      var s = freshState();
      if (!isObj(raw)) return s;
      s.xp = toInt(raw.xp, 1e7);

      if (isObj(raw.words)) {
        Object.keys(s.words).forEach(function (id) {
          if (isObj(raw.words[id])) s.words[id] = sanitizeWord(raw.words[id]);
        });
        // перенос прогресса v2: ключ-латиница -> ключ-иероглиф
        Object.keys(LEGACY_IDS).forEach(function (zh) {
          var legacy = LEGACY_IDS[zh];
          if (!isObj(raw.words[legacy])) return;
          var migrated = sanitizeWord(raw.words[legacy]);
          var cur = s.words[zh];
          var untouched = cur && cur.ok + cur.bad === 0 && !cur.seen && !cur.saved && !cur.manual
            && wordSkills(cur).length === 0;
          if (untouched) {
            migrated.status = autoStatus(migrated);
            s.words[zh] = migrated;
          }
        });
      }

      if (isObj(raw.lessons)) {
        CAT.lessons.forEach(function (l) {
          var v = raw.lessons[l.id];
          if (isObj(v)) s.lessons[l.id] = { done: v.done === true, best: toInt(v.best, 100), runs: toInt(v.runs, 1e5) };
        });
        // v2: единственный реальный урок назывался l1
        if (isObj(raw.lessons.l1) && raw.lessons.l1.done) {
          var first = (CAT.lessonsOfLevel[firstReadyLevel()] || [])[0];
          if (first && !s.lessons[first.id]) {
            s.lessons[first.id] = {
              done: true, best: toInt(raw.lessons.l1.best, 100), runs: toInt(raw.lessons.l1.runs, 1e5)
            };
          }
        }
      }

      s.bestStreak = toInt(raw.bestStreak, 1e5);
      if (isObj(raw.days)) {
        s.days = {
          last: goodDate(raw.days.last) ? raw.days.last : "",
          streak: toInt(raw.days.streak, 1e5),
          best: toInt(raw.days.best, 1e5)
        };
      }
      if (isObj(raw.stats)) Object.keys(s.stats).forEach(function (k) { s.stats[k] = toInt(raw.stats[k], 1e8); });

      var achList = buildAch();
      if (isObj(raw.ach)) {
        achList.forEach(function (a) { if (goodDate(raw.ach[a.id])) s.ach[a.id] = raw.ach[a.id]; });
      }
      if (isObj(raw.academy)) {
        ACADEMY.forEach(function (a) { if (raw.academy[a.id] === true) s.academy[a.id] = true; });
      }
      if (isObj(raw.mistakes)) {
        Object.keys(s.words).forEach(function (id) {
          var n = toInt(raw.mistakes[id], 1e5);
          if (n > 0) {
            s.mistakes[id] = n;
            var sk = isObj(raw.mistakeSk) && Array.isArray(raw.mistakeSk[id])
              ? raw.mistakeSk[id].filter(function (k) { return SKILL_IDS.indexOf(k) >= 0; }) : [];
            if (sk.length) s.mistakeSk[id] = Array.from(new Set(sk));
          }
        });
      }
      if (isObj(raw.taskErrors)) {
        CAT.allSentences.forEach(function (x) {
          var n = toInt(raw.taskErrors["bd-" + x.sn.id], 1e5);
          if (n > 0) s.taskErrors["bd-" + x.sn.id] = n;
        });
      }
      if (isObj(raw.ch)) {
        ALL_MODES.forEach(function (c) {
          var v = raw.ch[c.id];
          if (isObj(v)) s.ch[c.id] = { runs: toInt(v.runs, 1e5), best: toInt(v.best, 1e5) };
        });
      }
      if (isObj(raw.activity)) {
        Object.keys(raw.activity).filter(goodDate).sort().slice(-60).forEach(function (k) {
          s.activity[k] = toInt(raw.activity[k], 1e6);
        });
      }
      return s;
    }

    function exportJson(s) {
      return JSON.stringify({
        app: "HANZI QUEST",
        format: STATE_VERSION,
        exportedAt: new Date().toISOString(),
        progress: s
      }, null, 2);
    }

    function parseImport(text) {
      var o;
      try { o = JSON.parse(text); } catch (e) {
        return { ok: false, error: "\u041d\u0435 \u0443\u0434\u0430\u043b\u043e\u0441\u044c \u043f\u0440\u043e\u0447\u0438\u0442\u0430\u0442\u044c \u0434\u0430\u043d\u043d\u044b\u0435. \u041f\u0440\u043e\u0432\u0435\u0440\u044c, \u0447\u0442\u043e \u0444\u0430\u0439\u043b \u0438\u043b\u0438 \u0442\u0435\u043a\u0441\u0442 \u0446\u0435\u043b\u0438\u043a\u043e\u043c, \u0431\u0435\u0437 \u043e\u0431\u0440\u0435\u0437\u0430\u043d\u043d\u044b\u0445 \u0447\u0430\u0441\u0442\u0435\u0439." };
      }
      if (!isObj(o) || o.app !== "HANZI QUEST" || !isObj(o.progress)) {
        return { ok: false, error: "\u042d\u0442\u043e \u043d\u0435 \u0444\u0430\u0439\u043b \u043f\u0440\u043e\u0433\u0440\u0435\u0441\u0441\u0430 HANZI QUEST." };
      }
      var v = o.progress.v === void 0 ? 1 : Number(o.progress.v);
      if (!Number.isInteger(v) || v < 1) {
        return { ok: false, error: "\u0412 \u0444\u0430\u0439\u043b\u0435 \u0443\u043a\u0430\u0437\u0430\u043d\u0430 \u043d\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043d\u0430\u044f \u0432\u0435\u0440\u0441\u0438\u044f \u0434\u0430\u043d\u043d\u044b\u0445." };
      }
      if (v > STATE_VERSION) {
        return { ok: false, error: "\u0424\u0430\u0439\u043b \u0441\u043e\u0437\u0434\u0430\u043d \u0431\u043e\u043b\u0435\u0435 \u043d\u043e\u0432\u043e\u0439 \u0432\u0435\u0440\u0441\u0438\u0435\u0439 HANZI QUEST (\u0444\u043e\u0440\u043c\u0430\u0442 " + v + "). \u042d\u0442\u0430 \u0432\u0435\u0440\u0441\u0438\u044f \u043f\u043e\u043d\u0438\u043c\u0430\u0435\u0442 \u0444\u043e\u0440\u043c\u0430\u0442\u044b \u0434\u043e " + STATE_VERSION + "." };
      }
      if (!["xp", "words", "lessons", "stats"].some(function (k) { return k in o.progress; })) {
        return { ok: false, error: "\u0412 \u0444\u0430\u0439\u043b\u0435 \u043d\u0435\u0442 \u0434\u0430\u043d\u043d\u044b\u0445 \u043f\u0440\u043e\u0433\u0440\u0435\u0441\u0441\u0430." };
      }
      return { ok: true, state: sanitize(o.progress), from: v };
    }

    function markSeen(s, ids) {
      var words = {};
      for (var k in s.words) words[k] = s.words[k];
      ids.forEach(function (id) {
        if (!words[id] || words[id].seen) return;
        var w = {};
        for (var kk in words[id]) w[kk] = words[id][kk];
        w.seen = true;
        w.status = autoStatus(w);
        words[id] = w;
      });
      var n = {};
      for (var k2 in s) n[k2] = s[k2];
      n.words = words;
      return n;
    }

    function applyAnswer(s, info) {
      var t = dayKey();
      var n = {};
      for (var k in s) n[k] = s[k];
      var words = {}, stats = {}, mistakes = {}, mistakeSk = {}, taskErrors = {}, days = {}, activity = {};
      for (var a in s.words) words[a] = s.words[a];
      for (var b in s.stats) stats[b] = s.stats[b];
      for (var c in s.mistakes) mistakes[c] = s.mistakes[c];
      for (var d in s.mistakeSk) mistakeSk[d] = s.mistakeSk[d];
      for (var e in s.taskErrors) taskErrors[e] = s.taskErrors[e];
      for (var f in s.days) days[f] = s.days[f];
      for (var g in s.activity) activity[g] = s.activity[g];

      stats.answers += 1;
      if (info.correct) {
        stats.correct += 1;
        if (info.tone) stats.toneOk += 1;
        if (info.listen) stats.listenOk += 1;
      }
      var gain = info.correct ? (info.xp != null ? info.xp : (info.first ? XP_FIRST : XP_RETRY)) : 0;
      if (gain && s.stats) {
        n.xp = s.xp + gain;
        activity[t] = (activity[t] || 0) + gain;
      }

      (info.outcomes || []).forEach(function (o) {
        var base = words[o.id];
        if (!base || SKILL_IDS.indexOf(o.skill) < 0) return;
        var w = {};
        for (var kk in base) w[kk] = base[kk];
        var sk = {};
        for (var kk2 in base.sk) sk[kk2] = base.sk[kk2];
        sk[o.skill] = srsUpdate(sk[o.skill], o.ok, t);
        w.sk = sk;
        if (o.ok) w.ok += 1; else w.bad += 1;
        w.seen = true;
        w.status = autoStatus(w);
        words[o.id] = w;

        if (o.ok) {
          if (!info.retry && mistakes[o.id]) {
            var sks = mistakeSk[o.id] || [];
            if (sks.length === 0 || sks.indexOf(o.skill) >= 0) {
              var left = sks.filter(function (x) { return x !== o.skill; });
              if (left.length > 0) { mistakeSk[o.id] = left; mistakes[o.id] = left.length; }
              else { delete mistakes[o.id]; delete mistakeSk[o.id]; }
            }
          }
        } else {
          mistakes[o.id] = (mistakes[o.id] || 0) + 1;
          mistakeSk[o.id] = Array.from(new Set((mistakeSk[o.id] || []).concat([o.skill])));
        }
      });

      if (info.taskKey) {
        if (!info.taskOk) taskErrors[info.taskKey] = (taskErrors[info.taskKey] || 0) + 1;
        else if (!info.retry && taskErrors[info.taskKey]) {
          var leftN = taskErrors[info.taskKey] - 1;
          if (leftN > 0) taskErrors[info.taskKey] = leftN;
          else delete taskErrors[info.taskKey];
        }
      }

      if (days.last !== t) {
        days.streak = days.last === prevDayKey() ? days.streak + 1 : 1;
        days.last = t;
        if (days.streak > days.best) days.best = days.streak;
      }
      if (info.streak && info.streak > n.bestStreak) n.bestStreak = info.streak;

      n.words = words; n.stats = stats; n.mistakes = mistakes; n.mistakeSk = mistakeSk;
      n.taskErrors = taskErrors; n.days = days; n.activity = activity;
      return n;
    }

    // ------------------------------------------------------------ выборки
    function learnedWords(s) {
      return allWords.filter(function (w) { return s.words[w.id] && s.words[w.id].status !== "new"; });
    }

    function wordsLearned(s) {
      return allWords.filter(function (w) { return s.words[w.id] && s.words[w.id].status !== "new"; }).length;
    }

    function wordsKnown(s) {
      return allWords.filter(function (w) { return s.words[w.id] && s.words[w.id].status === "known"; }).length;
    }

    function learnedOfLevel(s, levelId) {
      return allWords.filter(function (w) {
        return w.level === levelId && s.words[w.id] && s.words[w.id].status !== "new";
      });
    }

    function dueItems(s, today) {
      today = today || dayKey();
      var out = [];
      allWords.forEach(function (w) {
        var st = s.words[w.id];
        if (!st) return;
        var tested = wordSkills(st);
        if (tested.length) {
          tested.forEach(function (k) {
            var d = st.sk[k].due;
            if (!d || d <= today) out.push({ id: w.id, skill: k, due: d || today });
          });
        } else if (wordLegacy(st)) {
          out.push({ id: w.id, skill: "tr", due: today, legacy: true });
        }
      });
      return out.sort(function (a, b) { return a.due < b.due ? -1 : a.due > b.due ? 1 : 0; });
    }

    function nextDueDate(s, today) {
      var best = "";
      allWords.forEach(function (w) {
        var d = s.words[w.id] ? wordDue(s.words[w.id], today) : "";
        if (d && d > today && (!best || d < best)) best = d;
      });
      return best;
    }

    function reviewSummary(s) {
      var today = dayKey();
      var items = dueItems(s, today);
      var ids = {};
      items.forEach(function (i) { ids[i.id] = true; });
      return {
        dueWords: Object.keys(ids).length,
        dueItems: items.length,
        mistakes: Object.keys(s.mistakes).length + Object.keys(s.taskErrors).length,
        learned: wordsLearned(s),
        next: nextDueDate(s, today)
      };
    }

    function currentStreak(s) {
      var l = s.days.last;
      return l === dayKey() || l === prevDayKey() ? s.days.streak : 0;
    }

    // ------------------------------------------------------------ задания урока
    function clozeFor(lesson) {
      if (!lesson.sentences.length) return [];
      var out = [];
      lesson.sentences.forEach(function (sn) {
        var cl = clozeForSentence(sn, lesson, wordByZh);
        if (cl) out.push(cl);
      });
      return out;
    }

    function lessonQuestions(lessonId, opts) {
      var withAudio = !!(opts && opts.audio);
      var lesson = CAT.lessonById[lessonId];
      if (!lesson) return [];
      var ws = lesson.words.map(function (id) { return wordById[id]; }).filter(Boolean);
      if (!ws.length) return [];
      var lv = CAT.levelById[lesson.level];
      var pool = ws.length >= 4 ? ws : (lv ? lv.words : allWords);

      var wordQs = ws.map(function (w, i) {
        if (withAudio && i % 3 === 2) {
          var slot = Math.floor((i - 2) / 3);
          if (slot % 3 === 2 && toneSafe(w)) return qListenTone(w);
          return slot % 2 ? qListenZh(w, pool, allWords) : qListenRu(w, pool, allWords);
        }
        if (i % 5 === 2) return qPinyin(w);
        if (i % 7 === 5 && toneable(w)) return qTone(w, w.sandhi ? sylsOf(w.py).length - 1 : void 0);
        return i % 2 ? qRuZh(w, pool, allWords) : qZhRu(w, pool, allWords);
      });

      var extras = [];
      if (ws.length >= 4) {
        var firstIds = ws.slice(0, 5).map(function (w) { return w.id; });
        if (firstIds.length >= 4) extras.push(qMatch(firstIds, wordById, "mt-" + lesson.id));
      }
      lesson.sentences.forEach(function (sn) {
        extras.push(qBuild(sn, lesson, wordById, wordByZh));
      });
      clozeFor(lesson).forEach(function (c) { extras.push(qCloze(c, wordById)); });

      var out = [], ei = 0;
      var every = Math.max(2, Math.ceil(wordQs.length / Math.max(1, extras.length + 1)));
      wordQs.forEach(function (q, i) {
        out.push(q);
        if ((i + 1) % every === 0 && ei < extras.length) out.push(extras[ei++]);
      });
      while (ei < extras.length) out.push(extras[ei++]);

      var seen = {}, uniq = [];
      out.forEach(function (q) { if (q && !seen[q.id]) { seen[q.id] = true; uniq.push(q); } });
      return uniq.slice(0, 22);
    }

    function questionForSkill(id, skill, pool) {
      var w = wordById[id];
      if (!w) return null;
      if (skill === "tr") return qZhRu(w, pool, allWords);
      if (skill === "zh") return qRuZh(w, pool, allWords);
      if (skill === "py") return qPinyin(w);
      if (skill === "tone") return toneable(w) ? qTone(w, w.sandhi ? sylsOf(w.py).length - 1 : void 0) : qPinyin(w);
      if (skill === "lis") {
        if (toneSafe(w) && Math.random() < 0.3) return qListenTone(w);
        return Math.random() < 0.5 ? qListenRu(w, pool, allWords) : qListenZh(w, pool, allWords);
      }
      if (skill === "sent") {
        var opts = [];
        (CAT.buildsByWord[id] || []).forEach(function (x) {
          opts.push(qBuild(x.sn, x.lesson, wordById, wordByZh));
        });
        (CAT.clozesByWord[id] || []).forEach(function (c) { opts.push(qCloze(c, wordById)); });
        return opts.length ? opts[Math.floor(Math.random() * opts.length)] : null;
      }
      return null;
    }

    function challengeQuestions(mode, s) {
      var pool = learnedWords(s);
      var flat = pool.filter(function (w) { return !w.sandhi && toneable(w); });
      if (mode === "blitz") {
        if (!pool.length) return [];
        var out = [];
        for (var i = 0; i < 40; i++) {
          var w = pool[Math.floor(Math.random() * pool.length)];
          var q = Math.random() < 0.5 ? qZhRu(w, pool, allWords) : qRuZh(w, pool, allWords);
          out.push(Object.assign({}, q, { id: q.id + "-" + i }));
        }
        return out;
      }
      if (mode === "tones") {
        return pick(flat, Math.min(8, flat.length)).map(function (w, i) {
          return i % 2 === 0 ? qTone(w) : qPinyin(w);
        });
      }
      if (mode === "listen") {
        if (!pool.length) return [];
        var words = pick(pool, Math.min(6, pool.length));
        var lw = words.map(function (w, i) {
          if (i === 2 && toneSafe(w)) return qListenTone(w);
          return i % 2 ? qListenZh(w, pool, allWords) : qListenRu(w, pool, allWords);
        });
        // Если слов мало, добираем второй тип вопроса по тем же словам.
        words.forEach(function (w) {
          if (lw.length >= 6) return;
          if (!lw.some(function (q) { return q.id === "lr-" + w.id; })) lw.push(qListenRu(w, pool, allWords));
          if (lw.length >= 6) return;
          if (!lw.some(function (q) { return q.id === "lz-" + w.id; })) lw.push(qListenZh(w, pool, allWords));
          if (lw.length >= 6 || !toneSafe(w)) return;
          if (!lw.some(function (q) { return q.id.indexOf("lt-" + w.id) === 0; })) lw.push(qListenTone(w));
        });
        var known = {};
        pool.forEach(function (w) { known[w.id] = true; });
        var ready = CAT.allSentences.filter(function (x) {
          return x.sn.toks.every(function (t) {
            var w = wordByZh[t[0]];
            return !w || known[w.id];
          });
        });
        var ls = pick(ready, Math.min(2, ready.length)).map(function (x) {
          return qListenSentence(x.sn, x.lesson, wordById, wordByZh);
        });
        return shuffle(lw.concat(ls));
      }
      if (mode === "build") {
        return pick(CAT.allSentences, Math.min(5, CAT.allSentences.length)).map(function (x) {
          return qBuild(x.sn, x.lesson, wordById, wordByZh);
        });
      }
      if (mode === "cloze") {
        return pick(CAT.allClozes, Math.min(5, CAT.allClozes.length)).map(function (c) {
          return qCloze(c, wordById);
        });
      }
      if (mode === "due") {
        return shuffle(dueItems(s).slice(0, REVIEW_LIMIT)).map(function (it) {
          return questionForSkill(it.id, it.skill, pool) || qZhRu(wordById[it.id], pool, allWords);
        });
      }
      if (mode === "review") {
        return pick(pool, Math.min(10, pool.length)).map(function (w) {
          var st = s.words[w.id];
          var t = wordSkills(st);
          var skill;
          if (t.length) {
            var min = Math.min.apply(null, t.map(function (k) { return st.sk[k].step; }));
            var c = t.filter(function (k) { return st.sk[k].step === min; });
            skill = c[Math.floor(Math.random() * c.length)];
          } else skill = Math.random() < 0.5 ? "tr" : "zh";
          return questionForSkill(w.id, skill, pool) || qZhRu(w, pool, allWords);
        });
      }
      if (mode === "mistakes") {
        var items = [];
        Object.keys(s.mistakes).forEach(function (id) {
          if (!wordById[id]) return;
          var sk = (s.mistakeSk[id] || []).filter(function (k) { return SKILL_IDS.indexOf(k) >= 0; });
          (sk.length ? sk : ["tr"]).forEach(function (k) { items.push({ id: id, skill: k }); });
        });
        var qs = shuffle(items).slice(0, 8).map(function (it) {
          return questionForSkill(it.id, it.skill, allWords) || qZhRu(wordById[it.id], allWords, allWords);
        }).filter(Boolean);
        var tasks = Object.keys(s.taskErrors).map(function (k) {
          return CAT.sentenceById[k.slice(3)];
        }).filter(Boolean).slice(0, 3).map(function (x) {
          return qBuild(x.sn, x.lesson, wordById, wordByZh);
        });
        return shuffle(qs.concat(tasks));
      }
      return [];
    }

    // ------------------------------------------------------------ достижения
    function countWords(s, f) {
      return Object.keys(s.words).filter(function (id) {
        return wordById[id] && f(s.words[id]);
      }).length;
    }

    function buildAch() {
      return [
        { id: "first", zh: "\u59cb", title: "\u041f\u0435\u0440\u0432\u044b\u0439 \u0441\u0432\u0438\u0442\u043e\u043a", desc: "\u041f\u0440\u043e\u0439\u0434\u0438 \u043f\u0435\u0440\u0432\u044b\u0439 \u0443\u0440\u043e\u043a", test: function (s) { return lessonsDone(s) >= 1; } },
        { id: "perfect", zh: "\u5168", title: "\u0427\u0438\u0441\u0442\u044b\u0439 \u043b\u0438\u0441\u0442", desc: "\u041f\u0440\u043e\u0439\u0434\u0438 \u0443\u0440\u043e\u043a \u0431\u0435\u0437 \u0435\u0434\u0438\u043d\u043e\u0439 \u043e\u0448\u0438\u0431\u043a\u0438", test: function (s) { return s.stats.perfect > 0; } },
        { id: "streak5", zh: "\u8fde", title: "\u041f\u044f\u0442\u044c \u043f\u043e\u0434\u0440\u044f\u0434", desc: "\u0414\u0430\u0439 5 \u0432\u0435\u0440\u043d\u044b\u0445 \u043e\u0442\u0432\u0435\u0442\u043e\u0432 \u043f\u043e\u0434\u0440\u044f\u0434", test: function (s) { return s.bestStreak >= 5; } },
        { id: "words10", zh: "\u5341", title: "\u0414\u0435\u0441\u044f\u0442\u044c \u0441\u043b\u043e\u0432", desc: "\u041e\u0442\u0432\u0435\u0442\u044c \u0432\u0435\u0440\u043d\u043e \u043d\u0430 \u0432\u043e\u043f\u0440\u043e\u0441\u044b \u043f\u043e 10 \u0440\u0430\u0437\u043d\u044b\u043c \u0441\u043b\u043e\u0432\u0430\u043c", test: function (s) { return countWords(s, function (w) { return w.ok > 0; }) >= 10; } },
        { id: "known5", zh: "\u8bb0", title: "\u0412 \u043f\u0430\u043c\u044f\u0442\u0438", desc: "\u0414\u043e\u0432\u0435\u0434\u0438 5 \u0441\u043b\u043e\u0432 \u0434\u043e \u0441\u0442\u0430\u0442\u0443\u0441\u0430 \u00ab\u0417\u043d\u0430\u044e\u00bb", test: function (s) { return countWords(s, function (w) { return w.status === "known"; }) >= 5; } },
        { id: "tones", zh: "\u8c03", title: "\u0417\u043d\u0430\u0442\u043e\u043a \u0442\u043e\u043d\u043e\u0432", desc: "\u0414\u0430\u0439 5 \u0432\u0435\u0440\u043d\u044b\u0445 \u043e\u0442\u0432\u0435\u0442\u043e\u0432 \u0432 \u0437\u0430\u0434\u0430\u043d\u0438\u044f\u0445 \u043d\u0430 \u0442\u043e\u043d\u044b", test: function (s) { return s.stats.toneOk >= 5; } },
        { id: "academy", zh: "\u5b66", title: "\u0421\u0442\u0443\u0434\u0435\u043d\u0442 \u0430\u043a\u0430\u0434\u0435\u043c\u0438\u0438", desc: "\u041e\u0442\u043a\u0440\u043e\u0439 \u0432\u0441\u0435 5 \u0440\u0430\u0437\u0434\u0435\u043b\u043e\u0432 \u0410\u043a\u0430\u0434\u0435\u043c\u0438\u0438", test: function (s) { return ACADEMY.every(function (a) { return s.academy[a.id]; }); } },
        { id: "collector", zh: "\u85cf", title: "\u041b\u0438\u0447\u043d\u0430\u044f \u043a\u043e\u043b\u043b\u0435\u043a\u0446\u0438\u044f", desc: "\u0414\u043e\u0431\u0430\u0432\u044c 3 \u0441\u043b\u043e\u0432\u0430 \u0432 \u043b\u0438\u0447\u043d\u044b\u0439 \u0441\u043f\u0438\u0441\u043e\u043a", test: function (s) { return countWords(s, function (w) { return w.saved; }) >= 3; } },
        { id: "challenger", zh: "\u6218", title: "\u0418\u0441\u043f\u044b\u0442\u0430\u0442\u0435\u043b\u044c", desc: "\u0417\u0430\u0432\u0435\u0440\u0448\u0438 \u043b\u044e\u0431\u043e\u0435 \u0438\u0441\u043f\u044b\u0442\u0430\u043d\u0438\u0435", test: function (s) { return s.stats.challenges >= 1; } },
        { id: "lessons5", zh: "\u4e94", title: "\u041f\u044f\u0442\u044c \u0443\u0440\u043e\u043a\u043e\u0432", desc: "\u041f\u0440\u043e\u0439\u0434\u0438 5 \u0443\u0440\u043e\u043a\u043e\u0432", test: function (s) { return lessonsDone(s) >= 5; } },
        { id: "lessons10", zh: "\u5341\u8bfe", title: "\u0414\u0435\u0441\u044f\u0442\u044c \u0443\u0440\u043e\u043a\u043e\u0432", desc: "\u041f\u0440\u043e\u0439\u0434\u0438 10 \u0443\u0440\u043e\u043a\u043e\u0432", test: function (s) { return lessonsDone(s) >= 10; } },
        { id: "lessons25", zh: "\u5b66\u7ae5", title: "\u041f\u043e\u043b\u043e\u0432\u0438\u043d\u0430 \u043f\u0443\u0442\u0438", desc: "\u041f\u0440\u043e\u0439\u0434\u0438 25 \u0443\u0440\u043e\u043a\u043e\u0432", test: function (s) { return lessonsDone(s) >= 25; } },
        { id: "level1", zh: "\u7ea7", title: "HSK 1 \u043f\u0440\u043e\u0439\u0434\u0435\u043d", desc: "\u041f\u0440\u043e\u0439\u0434\u0438 \u0432\u0441\u0435 \u0443\u0440\u043e\u043a\u0438 \u043f\u0435\u0440\u0432\u043e\u0433\u043e \u0443\u0440\u043e\u0432\u043d\u044f", test: function (s) { return levelComplete(s, firstReadyLevel()); } },
        { id: "level2", zh: "\u4e8c", title: "HSK 2 \u043f\u0440\u043e\u0439\u0434\u0435\u043d", desc: "\u041f\u0440\u043e\u0439\u0434\u0438 \u0432\u0441\u0435 \u0443\u0440\u043e\u043a\u0438 \u0432\u0442\u043e\u0440\u043e\u0433\u043e \u0443\u0440\u043e\u0432\u043d\u044f", test: function (s) { return levelComplete(s, "hsk2"); } },
        { id: "ears", zh: "\u542c", title: "\u0421\u043b\u0443\u0445", desc: "\u0414\u0430\u0439 10 \u0432\u0435\u0440\u043d\u044b\u0445 \u043e\u0442\u0432\u0435\u0442\u043e\u0432 \u043d\u0430 \u0441\u043b\u0443\u0445", test: function (s) { return s.stats.listenOk >= 10; } },
        { id: "ears50", zh: "\u806a", title: "\u0422\u043e\u043d\u043a\u0438\u0439 \u0441\u043b\u0443\u0445", desc: "\u0414\u0430\u0439 50 \u0432\u0435\u0440\u043d\u044b\u0445 \u043e\u0442\u0432\u0435\u0442\u043e\u0432 \u043d\u0430 \u0441\u043b\u0443\u0445", test: function (s) { return s.stats.listenOk >= 50; } }
      ];
    }

    // ------------------------------------------------------------ API
    return {
      cat: CAT,
      STATE_VERSION: STATE_VERSION, STORE_KEY: STORE_KEY, BACKUP_KEY: BACKUP_KEY, THEME_KEY: THEME_KEY,
      SRS_INTERVALS: SRS_INTERVALS, REVIEW_LIMIT: REVIEW_LIMIT,
      XP_FIRST: XP_FIRST, XP_RETRY: XP_RETRY, XP_LESSON_BONUS: XP_LESSON_BONUS,
      XP_PERFECT_BONUS: XP_PERFECT_BONUS, XP_CHALLENGE_BONUS: XP_CHALLENGE_BONUS,
      ACH_BONUS_XP: ACH_BONUS_XP,
      SKILLS: SKILLS, SKILL_IDS: SKILL_IDS, LEVEL_TITLES: LEVEL_TITLES,
      TONE_INFO: TONE_INFO, ACADEMY: ACADEMY, RADICALS: RADICALS, STRUCTS: STRUCTS,
      COMPOSE: COMPOSE, STROKE_CHARS: STROKE_CHARS, STROKE_NAMES: STROKE_NAMES,
      STROKE_RULES: STROKE_RULES, GRAMMAR: GRAMMAR, PARTS: PARTS,
      CHALLENGES: CHALLENGES, REVIEW_MODES: REVIEW_MODES, ALL_MODES: ALL_MODES,

      levels: CAT.levels, levelById: CAT.levelById, sections: CAT.sections,
      lessons: CAT.lessons, lessonById: CAT.lessonById, lessonsOfLevel: CAT.lessonsOfLevel,
      words: allWords, wordById: wordById, wordByZh: wordByZh, wordsOfLesson: CAT.wordsOfLesson,
      categoriesOfLevel: CAT.categoriesOfLevel, allSentences: CAT.allSentences, allClozes: CAT.allClozes,
      firstReadyLevel: firstReadyLevel,

      parseSyl: parseSyl, applyTone: applyTone, sylsOf: sylsOf, toneName: toneName,
      shortRu: shortRu, normText: normText, shuffle: shuffle, pick: pick,
      dayKey: dayKey, prevDayKey: prevDayKey, addDays: addDays, fmtDate: fmtDate,
      levelInfo: levelInfo, plWords: plWords, plLessons: plLessons, confLabel: confLabel,
      hanziLen: hanziLen, toneable: toneable, toneSafe: toneSafe,

      wordSkills: wordSkills, masteredSkills: masteredSkills, autoStatus: autoStatus,
      effStatus: effStatus, wordLegacy: wordLegacy, wordDue: wordDue, wordLast: wordLast,
      confidence: confidence, srsUpdate: srsUpdate,

      buildAch: buildAch,
      freshState: freshState, sanitize: sanitize, sanitizeWord: sanitizeWord,
      exportJson: exportJson, parseImport: parseImport, markSeen: markSeen, applyAnswer: applyAnswer,

      lessonsDone: lessonsDone, lessonsDoneOfLevel: lessonsDoneOfLevel, levelComplete: levelComplete,
      levelProgress: levelProgress, lessonUnlocked: lessonUnlocked, nextLessonId: nextLessonId,
      learnedWords: learnedWords, learnedOfLevel: learnedOfLevel,
      wordsLearned: wordsLearned, wordsKnown: wordsKnown, currentStreak: currentStreak,
      dueItems: dueItems, nextDueDate: nextDueDate, reviewSummary: reviewSummary,

      lessonQuestions: lessonQuestions, clozeFor: clozeFor, questionForSkill: questionForSkill,
      challengeQuestions: challengeQuestions
    };
  }

  return { buildVM: buildVM, buildCatalog: buildCatalog };
})();
/* ==HQ:VM-END== */
