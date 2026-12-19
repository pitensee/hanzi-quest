/* HANZI QUEST — озвучка. Отдельный слой без React и DOM: голоса браузера,
   настройки, воспроизведение. В Node проверяется с заглушкой speechSynthesis.
   Встроенные записи работают при запуске из файла. */
var AUDIO = (function () {
  "use strict";

  var KEY = "hq-audio";
  var DEFAULTS = { on: true, rate: 0.85, slow: 0.6, auto: true, voice: "" };
  var st = {};
  var subs = [];
  var voicesCache = [];
  var current = null;
  var last = null;

  function defaults() {
    var o = {};
    for (var k in DEFAULTS) o[k] = DEFAULTS[k];
    return o;
  }

  function clamp(n, a, b) {
    n = Number(n);
    return isFinite(n) ? Math.max(a, Math.min(b, n)) : a;
  }

  function store() {
    try { return typeof localStorage !== "undefined" ? localStorage : null; }
    catch (e) { return null; }
  }

  function synth() {
    try { return (typeof window !== "undefined" && window.speechSynthesis) || null; }
    catch (e) { return null; }
  }

  function UttCtor() {
    try { return typeof SpeechSynthesisUtterance !== "undefined" ? SpeechSynthesisUtterance : null; }
    catch (e) { return null; }
  }

  // ---------------------------------------------------------------- подписки
  function emit(ev, data) {
    for (var i = 0; i < subs.length; i++) {
      if (subs[i].ev !== ev) continue;
      try { subs[i].fn(data); } catch (e) { }
    }
  }

  function on(ev, fn) {
    var rec = { ev: ev, fn: fn };
    subs.push(rec);
    return function () {
      var i = subs.indexOf(rec);
      if (i >= 0) subs.splice(i, 1);
    };
  }

  // ---------------------------------------------------------------- голоса
  // Чем выше оценка, тем раньше голос в списке. Китайский обязателен.
  function rank(v) {
    var n = String(v.name || "").toLowerCase();
    var l = String(v.lang || "").toLowerCase().replace("_", "-");
    var s;
    if (l === "zh-cn") s = 20;
    else if (l.indexOf("zh") === 0) s = 10;
    else return -1;
    if (/xiaoxiao|xiaoyi|yunxi|yunjian|ting-ting|tingting|普通话|huihui|yaoyao|kangkang|meijia/.test(n)) s += 8;
    if (/natural|neural|online/.test(n)) s += 4;
    if (/google/.test(n)) s += 3;
    if (v.localService) s += 2;
    return s;
  }

  function refreshVoices() {
    var s = synth(), list = [];
    try { list = (s && s.getVoices && s.getVoices()) || []; } catch (e) { list = []; }
    var zh = [], seen = {};
    for (var i = 0; i < list.length; i++) {
      var v = list[i];
      var sc = rank(v);
      if (sc < 0) continue;
      var id = String(v.name || "") + "|" + String(v.lang || "");
      if (seen[id]) continue;
      seen[id] = true;
      zh.push({
        name: String(v.name || ""), lang: String(v.lang || ""),
        local: !!v.localService, score: sc, voice: v
      });
    }
    zh.sort(function (a, b) { return b.score - a.score; });
    voicesCache = zh;
    emit("change", status());
    return zh;
  }

  function pick() {
    if (!voicesCache.length) return null;
    if (st.voice) {
      for (var i = 0; i < voicesCache.length; i++) {
        if (voicesCache[i].name === st.voice) return voicesCache[i];
      }
    }
    return voicesCache[0];
  }

  function voices() {
    return voicesCache.map(function (x) {
      return { name: x.name, lang: x.lang, local: x.local };
    });
  }

  function hasClips() {
    return typeof HQ_CLIPS !== "undefined" && typeof Audio !== "undefined";
  }

  function available() {
    return !!(st.on && (hasClips() || (voicesCache.length && synth() && UttCtor())));
  }

  function status() {
    var v = pick();
    var why = !st.on ? "off" : hasClips() ? "ok" : !synth() ? "nosynth" : !voicesCache.length ? "novoice" : !UttCtor() ? "nouter" : "ok";
    return {
      on: !!st.on, ok: why === "ok",
      voice: hasClips() && (!st.voice || !v) ? "Встроенная озвучка" : v ? v.name : "",
      online: !!(v && !v.local && (st.voice || !hasClips())),
      count: voicesCache.length, why: why
    };
  }

  // ---------------------------------------------------------------- настройки
  function load() {
    var s = defaults();
    var ls = store();
    if (ls) {
      try {
        var raw = ls.getItem(KEY);
        if (raw) {
          var o = JSON.parse(raw);
          if (o && typeof o === "object") {
            s.on = o.on !== false;
            s.auto = o.auto !== false;
            s.rate = clamp(o.rate == null ? DEFAULTS.rate : o.rate, 0.5, 1.2);
            s.slow = clamp(o.slow == null ? DEFAULTS.slow : o.slow, 0.4, 1);
            s.voice = typeof o.voice === "string" ? o.voice : "";
          }
        }
      } catch (e) { }
    }
    st = s;
    refreshVoices();
    return st;
  }

  function save() {
    var ls = store();
    if (!ls) return false;
    try { ls.setItem(KEY, JSON.stringify(st)); return true; }
    catch (e) { return false; }
  }

  function get() {
    var o = {};
    for (var k in st) o[k] = st[k];
    return o;
  }

  function set(patch) {
    if (!patch) return get();
    if ("on" in patch) st.on = !!patch.on;
    if (!st.on) stop();
    if ("auto" in patch) st.auto = !!patch.auto;
    if ("rate" in patch) st.rate = clamp(patch.rate, 0.5, 1.2);
    if ("slow" in patch) st.slow = clamp(patch.slow, 0.4, 1);
    if ("voice" in patch) st.voice = String(patch.voice || "");
    save();
    emit("change", status());
    return get();
  }

  // ---------------------------------------------------------------- текст
  // В синтез уходит только китайское письмо и пунктуация: латиница и русский
  // заставили бы голос читать их по-английски.
  function clean(text) {
    return String(text == null ? "" : text)
      .replace(/[^\u3400-\u9FFF\u3000-\u303F\uFF01-\uFF65]/g, "");
  }

  // ---------------------------------------------------------------- звук
  function stop() {
    var c = current;
    current = null;
    if (c && c.player) c.player.pause();
    var s = synth();
    // Лишний cancel() перед первым speak() в некоторых браузерах «съедает» фразу.
    if (s && (c || s.speaking || s.pending)) {
      try { s.cancel(); } catch (e) { }
    }
    if (c && c.finish) c.finish();
  }

  function speak(key, text, opts) {
    opts = opts || {};
    if (!st.on) return false;
    var cleanText = clean(text);
    if (!cleanText) return false;
    var s = synth(), U = UttCtor();
    var packed = hasClips() && HQ_CLIPS[cleanText];
    if (packed && (!st.voice || !s || !U || !voicesCache.length)) {
      stop();
      var player = new Audio("data:audio/mpeg;base64," + packed);
      player.playbackRate = clamp(opts.rate != null ? opts.rate : (opts.slow ? st.slow : st.rate), 0.4, 1.4);
      var clipKey = key || ("t:" + cleanText);
      var clip = { player: player, finish: function () {
        if (clip.done) return;
        clip.done = true;
        if (current === clip) current = null;
        emit("end", { key: clipKey, text: cleanText });
        if (opts.onEnd) opts.onEnd();
      }};
      current = clip;
      last = {key: clipKey, text: cleanText};
      player.onplaying = function () { emit("start", {key: clipKey, text: cleanText}); };
      player.onended = clip.finish;
      function failed(e) {
        if (!clip.done) emit("error", {key: clipKey, error: e});
        clip.finish();
      }
      player.onerror = failed;
      try {
        var pending = player.play();
        if (pending) pending.catch(failed);
      } catch (e) { failed(e); return false; }
      return true;
    }
    if (!s || !U || !voicesCache.length) { emit("unavailable", status()); return false; }

    var voice = pick();
    stop();

    var rate = clamp(opts.rate != null ? opts.rate : (opts.slow ? st.slow : st.rate), 0.4, 1.4);
    var u;
    try { u = new U(cleanText); } catch (e) { return false; }
    u.lang = "zh-CN";
    u.rate = rate;
    u.pitch = 1;
    if (voice && voice.voice) u.voice = voice.voice;

    var id = key || ("t:" + cleanText);
    var token = { key: id, text: cleanText, done: false, onEnd: opts.onEnd };

    function finish() {
      if (token.done) return;
      token.done = true;
      if (current === token) current = null;
      clearTimeout(token.timer);
      emit("end", { key: token.key, text: token.text });
      if (typeof token.onEnd === "function") {
        try { token.onEnd(); } catch (e) { }
      }
    }

    token.finish = finish;
    current = token;
    last = { key: id, text: cleanText };
    u.onstart = function () { emit("start", { key: token.key, text: token.text }); };
    u.onend = finish;
    u.onerror = function (e) { emit("error", { key: token.key, error: e }); finish(); };
    // Страховка от браузеров, которые «забывают» прислать onend.
    token.timer = setTimeout(finish, Math.min(30000, 5000 + cleanText.length * 800));

    try { s.speak(u); }
    catch (e) { finish(); return false; }
    return true;
  }

  function replay(slow) {
    if (!last) return false;
    return speak(last.key, last.text, { slow: !!slow });
  }

  // Записи уже встроены в страницу.
  function preload() { return []; }

  function init() {
    load();
    var s = synth();
    if (s) {
      try {
        if (s.addEventListener) s.addEventListener("voiceschanged", refreshVoices);
      } catch (e) { }
      try { s.onvoiceschanged = refreshVoices; } catch (e) { }
    }
    // Голоса в Chrome/Edge приходят асинхронно, иногда после первого кадра.
    if (!voicesCache.length) {
      setTimeout(refreshVoices, 250);
      setTimeout(refreshVoices, 900);
      setTimeout(refreshVoices, 2000);
    }
    // Safari/iOS может отдать список голосов только после первого касания.
    try {
      if (typeof document !== "undefined" && document.addEventListener) {
        document.addEventListener("pointerdown", refreshVoices, { once: true });
      }
    } catch (e) { }
  }

  var api = {
    KEY: KEY,
    load: load, save: save, get: get, set: set,
    voices: voices, status: status, available: available,
    speak: speak, stop: stop, replay: replay, preload: preload,
    clean: clean, on: on
  };
  init();
  return api;
})();
