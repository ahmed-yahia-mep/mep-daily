/* MEP Engineer Companion — new shell. Data comes from the existing verified bank. */
(function () {
  'use strict';
  var DATA_BASE = location.pathname.indexOf('/v3/') >= 0 ? '../' : './';
  var KEY = 'mep-v3';
  var $ = function (id) { return document.getElementById(id); };
  var view = $('view');

  /* ---------- state ---------- */
  var state = load();
  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY));
      if (s && typeof s === 'object') return s;
    } catch (e) {}
    return { theme: 'dark', motion: 'full', items: {}, days: {}, xp: 0, tab: 'home', answers: 0, facts: 0,
      reminders: { on: true, slots: [6, 14, 21, 0], paused: false, quiet: false, quietFrom: 23, quietTo: 6, pending: null } };
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
  function rem() {
    if (!state.reminders) state.reminders = { on: true, slots: [6, 14, 21, 0], paused: false, quiet: false, quietFrom: 23, quietTo: 6, pending: null };
    if (!state.reminders.slots || !state.reminders.slots.length) state.reminders.slots = [6, 14, 21, 0];
    return state.reminders;
  }
  function today() { var d = new Date(); return d.toISOString().slice(0, 10); }
  function rec(id) { return state.items[id] || (state.items[id] = { seen: 0, ok: 0, bad: 0, streak: 0, interval: 0, due: 0, conf: '', blind: 0 }); }

  /* ---------- data ---------- */
  var DATA = { mcq: [], tf: [], essay: [], facts: [], code: [], ready: false };
  var PARTS = ['hv41.json','hv42.json','hv43.json','hv44.json','hv45.json','hv46.json','fire01.json','fire02.json','fire03.json','fire04.json','fire05.json'];
  var CODES = ['code01.json','code02.json','code03.json','code04.json','code05.json','code06.json'];
  function getJSON(u) {
    return fetch(DATA_BASE + u, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }
  function normMcq(it, kind) {
    return { id: it.id, kind: kind || 'mcq', topic: it.topic || '', d: it.d || '', q: it.q, opts: it.o || [], ans: it.a, why: it.why || '', traps: it.tr || it.xk || null,
      src: it.src || '', ct: it.ct || 'n', pp: it.pp, code: it.code || null };
  }
  function loadData() {
    return Promise.all([
      Promise.all(PARTS.map(getJSON)), getJSON('tf.json'), getJSON('essay.json'), getJSON('facts.json'), Promise.all(CODES.map(getJSON)).catch(function () { return []; })
    ]).then(function (res) {
      res[0].forEach(function (d) { (d.items || []).forEach(function (it) { DATA.mcq.push(normMcq(it, 'mcq')); }); });
      (res[1].items || []).forEach(function (it) {
        DATA.tf.push({ id: it.id, kind: 'tf', topic: it.topic, d: it.d, q: it.q, ans: it.a === true, why: it.why || it.r || '', traps: it.xk || null, src: it.src || '', ct: it.ct || 'n', pp: it.pp });
      });
      (res[2].items || []).forEach(function (it) {
        DATA.essay.push({ id: it.id, kind: 'essay', topic: it.topic, d: it.d, q: it.q, model: it.ans || '', src: it.src || '', ct: it.ct || 'n', pp: it.pp });
      });
      (res[3].items || []).forEach(function (it) {
        DATA.facts.push({ id: it.id, kind: 'fact', topic: it.topic, t: it.t, x: it.x || '', src: it.src || '', ct: it.ct || 'n', pp: it.pp });
      });
      (res[4] || []).forEach(function (d) { (d.items || []).forEach(function (it) { DATA.code.push(normMcq(it, 'code')); }); });
      DATA.ready = true;
      return DATA;
    });
  }
  function srcHTML(v){
    var t = String(v || ''), i = t.lastIndexOf(' — ');
    if (i < 0) return '<bdi dir="ltr">' + esc(t) + '</bdi>';
    return '<bdi dir="ltr">' + esc(t.slice(0, i)) + '</bdi>' + esc(t.slice(i));
  }
  function allItems() { return DATA.mcq.concat(DATA.tf, DATA.essay, DATA.code); }

  /* ---------- srs ---------- */
  var MIN = 60000, DAY = 86400000;
  function nextInterval(r, grade, conf) {
    if (grade === 'wrong') return 10 * MIN;
    if (grade === 'guessed') return 1 * DAY;
    if (grade === 'hard') return 2 * DAY;
    if (r.streak >= 3) return (r.streak >= 5 ? 14 : 7) * DAY;
    return 4 * DAY;
  }
  function gradeItem(it, correct, conf, partial, picked) {
    var r = rec(it.id);
    r.seen = (r.seen || 0) + 1;
    var g;
    if (correct === 'partial') g = 'hard';
    else if (!correct) g = 'wrong';
    else if (conf === 'guess') g = 'guessed';
    else if (conf === 'sure') g = 'ok';
    else g = 'hard';
    r.lastPick = (picked === undefined ? null : picked);
    r.lastAt = Date.now();
    if (!correct) {
      r.bad = (r.bad || 0) + 1; r.streak = 0; if (conf === 'sure') r.blind = (r.blind || 0) + 1;
      r.mtype = mistakeType(it, picked);
    }
    else { r.ok = (r.ok || 0) + 1; r.streak = (r.streak || 0) + 1; }
    r.conf = conf || '';
    r.interval = nextInterval(r, g, conf);
    r.due = Date.now() + r.interval;
    var d = state.days[today()] || (state.days[today()] = { answers: 0, ok: 0, facts: 0 });
    d.answers++; if (correct === true) d.ok++;
    state.answers = (state.answers || 0) + 1;
    state.xp = (state.xp || 0) + (correct === true ? (conf === 'sure' ? 12 : 8) : 2);
    save();
    return g;
  }
  // classify why it went wrong: unit, calculation, code interpretation, or the concept itself
  function mistakeType(it, picked) {
    if (!it || picked === null || picked === undefined || !it.opts) return 'concept';
    var right = it.opts[it.ans], mine = it.opts[picked];
    if (it.kind === 'code') return 'code';
    var a = parseQty(mine), b = parseQty(right);
    if (a && b) {
      if (a.u && b.u && a.u !== b.u) return 'unit';
      return 'calculation';
    }
    return 'concept';
  }
  function mtypeLabel(t) { return ({ unit: 'وحدات', calculation: 'حساب', code: 'قراءة كود', concept: 'فهم المفهوم', judgment: 'حكم هندسي' })[t] || 'فهم المفهوم'; }
  function dueItems(pool) {
    var now = Date.now();
    return pool.filter(function (it) { var r = state.items[it.id]; return r && r.due && r.due <= now; })
      .sort(function (a, b) { return (state.items[a.id].due || 0) - (state.items[b.id].due || 0); });
  }
  function freshItems(pool) { return pool.filter(function (it) { return !state.items[it.id] || !state.items[it.id].seen; }); }
  /* the practice cycle: every item once before any item twice, and it survives a reopen */
  function servedMap() { return state.served || (state.served = {}); }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function cycleQueue(pool) {
    var s = servedMap();
    var unseen = pool.filter(function (it) { return !s[it.id]; });
    var seen = pool.filter(function (it) { return s[it.id]; });
    shuffle(unseen); shuffle(seen);
    var out = [], got = {};
    unseen.concat(seen).forEach(function (it) { if (!got[it.id]) { got[it.id] = 1; out.push(it); } });
    return out;
  }
  function servedCount() { var s = servedMap(), n = 0; for (var k in s) if (s[k]) n++; return n; }

  /* ---------- numbers & units ---------- */
  function parseQty(s) {
    if (s === null || s === undefined) return null;
    var m = String(s).replace(/[٠-٩]/g, function (c) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(c); }).match(/(-?\d+(?:[.,]\d+)?)\s*([A-Za-z°%\/³².\-][A-Za-z0-9°%\/³².\-]*)?/);
    if (!m) return null;
    return { v: parseFloat(m[1].replace(',', '.')), u: (m[2] || '').toLowerCase().replace(/[\s.]/g, '') };
  }
  function numericVerdict(pickText, rightText) {
    var a = parseQty(pickText), b = parseQty(rightText);
    if (!a || !b || !b.v) return null;
    if (a.u && b.u && a.u !== b.u) return { level: 'bad', note: 'الوحدات مختلفة: ' + a.u + ' مش ' + b.u };
    var diff = Math.abs(a.v - b.v) / Math.abs(b.v);
    if (diff <= 0.05) return { level: 'ok', note: 'داخل ±5%' };
    if (diff <= 0.15) return { level: 'amber', note: 'قريب (±15%) — الرقم المضبوط ' + b.v + (b.u ? ' ' + b.u : '') };
    return { level: 'bad', note: 'خارج المدى' };
  }

  /* ---------- shell ---------- */
  // one numeral system for the whole interface: Latin digits, as he asked.
  function ar(n) { return String(n); }
  function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function codeLabel(c) { if (!c) return ''; if (typeof c === 'string') return c;
    var sec = c.sec ? String(c.sec) : '';
    if (sec && !/^(§|table|section|clause|fig|appendix)/i.test(sec)) sec = '§' + sec;
    return [c.name, c.ed].filter(Boolean).join(' ') + (sec ? ' ' + sec : ''); }
  // Latin runs (terms, numbers with units, formulas) are isolated so RTL text around them
  // never reorders the digits or pushes a unit to the wrong side.
  function richText(s) {
    var out = esc(s).replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); });
    // 1) a whole value is one LTR island: number, tolerance and unit together, so no digit
    //    can land between the degree sign and its letter and the unit can never split.
    // inside a value island the numerals are written in Latin digits: an engineering value is
    // one atomic LTR run, and mixing Arabic-Indic digits with a unit is what let the unit split.
    out = out.replace(/([-\u2212]?[\u0660-\u0669\d]+(?:[.,][\u0660-\u0669\d]+)?(?:\s*\u00b1\s*[\u0660-\u0669\d]+(?:[.,][\u0660-\u0669\d]+)?)?\s*(?:\u00b0C|\u00b0F|%|m\u00b3\/h|m3\/h|m\/s|L\/s|l\/s|CFM|cfm|GPM|gpm|kPa|Pa|bar|psi|in\.wg|mm|cm|kW\/TR|kW|TR|HP|hp|ft|m))(?!\w)/g,
      function (m) {
        return '<span class="val" dir="ltr">' + m.replace(/\u2212/g, '-') + '</span>';
      });
    // 2) remaining Latin runs (terms, formulas) are islands too, but never inside one
    out = out.replace(/(<span class="(?:val|ltr)[^"]*" dir="ltr">[^<]*<\/span>)|([A-Za-z][A-Za-z0-9.\/%\-]*(?:\s+[A-Za-z][A-Za-z0-9.\/%\-]*)*)/g,
      function (m, island, word) { return island || '<span class="ltr' + (word.length > 34 ? '' : ' nw') + '" dir="ltr">' + word + '</span>'; });
    return out;
  }
  function topicColor(t) { return t === 'HVAC' ? 'var(--hvac)' : t === 'Firefighting' ? 'var(--fire)' : t === 'Plumbing' ? 'var(--plumb)' : 'var(--duct)'; }
  function toast(msg) { var t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(function () { t.hidden = true; }, 2200); }
  function applyTheme() {
    document.body.setAttribute('data-theme', state.theme === 'light' ? 'light' : 'dark');
    document.body.setAttribute('data-motion', state.motion === 'reduced' ? 'reduced' : 'full');
    var m = document.querySelector('meta[name=theme-color]');
    if (m) m.setAttribute('content', state.theme === 'light' ? '#F4F7FC' : '#0B1220');
  }
  function level() { return Math.max(1, Math.floor((state.xp || 0) / 250) + 1); }

  function route(tab) {
    var lc = $('lvlChip'); if (lc) lc.textContent = 'Lv ' + ar(level());
    state.tab = tab; save();
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === tab || (tab === 'mistakes' && b.getAttribute('data-tab') === 'progress')); });
    ({ home: viewHome, practice: viewPractice, library: viewLibrary, progress: viewProgress, profile: viewProfile, mistakes: viewMistakes }[tab] || viewHome)();
    view.classList.remove('enter');
    void view.offsetWidth;
    view.classList.add('enter');
  }

  /* ---------- daily companion: streak, bites, reminder slots ---------- */
  function streakDays() {
    var n = 0, d = new Date();
    for (var i = 0; i < 400; i++) {
      var key = d.toISOString().slice(0, 10);
      var day = state.days[key];
      if (day && (day.answers > 0 || day.facts > 0)) n++;
      else if (i > 0) break;                       // today not done yet does not break the streak
      d = new Date(d.getTime() - 86400000);
    }
    return n;
  }
  // His own four: 05:00, 14:00, 21:00, 00:00 — editable, one to four a day, pausable.
  function slots() { return rem().slots.slice().sort(function (a, b) { return a - b; }); }
  function kindFor(h) { return h === 6 ? 'معلومة' : h === 21 || h === 0 ? 'مراجعة' : 'سؤال'; }
  function nextSlot() {
    var r = rem();
    if (r.paused || !r.on) return { h: -1, kind: 'paused' };
    var now = new Date(), mins = now.getHours() * 60 + now.getMinutes();
    var list = slots();
    for (var i = 0; i < list.length; i++) if (list[i] * 60 > mins) return { h: list[i], kind: kindFor(list[i]) };
    return { h: list[0], kind: kindFor(list[0]), tomorrow: true };
  }
  function slotLabel(s) {
    if (s.h < 0) return 'متوقف';
    return ar((s.h < 10 ? '0' : '') + s.h) + ':00 — ' + (s.kind || '');
  }
  function inQuiet(d) {
    var r = rem(); if (!r.quiet) return false;
    var h = d.getHours();
    return r.quietFrom <= r.quietTo ? (h >= r.quietFrom && h < r.quietTo) : (h >= r.quietFrom || h < r.quietTo);
  }

  // A slot never sends a generic nudge: due item, then a forgotten concept, then the weakest area, then the bite.
  function pickReminderItem() {
    var due = dueItems(allItems());
    if (due.length) return { kind: 'question', item: due[0] };
    var forgotten = allItems().filter(function (it) {
      var r = state.items[it.id];
      return r && r.seen && r.due && (Date.now() - r.due) > 3 * 86400000;
    }).sort(function (a, b) { return state.items[a.id].due - state.items[b.id].due; });
    if (forgotten.length) return { kind: 'question', item: forgotten[0] };
    var t = statsByTopic();
    var weak = Object.keys(t).filter(function (k) { return t[k].seen >= 2; }).sort(function (a, b) { return t[a].pct - t[b].pct; })[0];
    if (weak) {
      var pool = allItems().filter(function (it) { return it.topic === weak; });
      if (pool.length) return { kind: 'question', item: pool[Math.floor(Date.now() / 86400000) % pool.length] };
    }
    var bites = window.BITES || [];
    var bite = bites.length ? bites[Math.floor(Date.now() / 86400000) % bites.length] : null;
    return bite ? { kind: 'bite', bite: bite } : null;
  }
  function pickBite() {
    var bites = window.BITES || [];
    if (!bites.length) return null;
    // one new fact per app open, no repeat until the pool has cycled
    if (!S.bite) {
      var seen = state.biteSeen || (state.biteSeen = []);
      var pool = bites.filter(function (b) { return seen.indexOf(b.id) < 0; });
      if (!pool.length) { seen.length = 0; pool = bites.slice(); }
      var pick = pool[Math.floor(Math.random() * pool.length)];
      seen.push(pick.id);
      while (seen.length > bites.length) seen.shift();
      S.bite = pick;
      save();
    }
    return S.bite;
  }

  /* ---------- home ---------- */
  function statsByTopic() {
    var out = {};
    allItems().forEach(function (it) {
      var r = state.items[it.id]; if (!r || !r.seen) return;
      var t = it.topic || 'Other';
      out[t] = out[t] || { seen: 0, ok: 0 };
      out[t].seen += (r.seen || 0); out[t].ok += (r.ok || 0);
    });
    Object.keys(out).forEach(function (t) { out[t].pct = out[t].seen ? Math.min(100, Math.round(100 * out[t].ok / out[t].seen)) : 0; });
    return out;
  }
  function ring(pct, color) {
    var r = 26, c = 2 * Math.PI * r, off = c * (1 - Math.min(100, Math.max(0, pct)) / 100);
    return '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="' + r + '" fill="none" stroke="var(--card2)" stroke-width="6"/>' +
      '<circle cx="32" cy="32" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="6" stroke-linecap="round" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '" transform="rotate(-90 32 32)"/></svg>';
  }
  function pickHomeQuestion() {
    if (!S.homeQ) {
      var pool = DATA.mcq.concat(DATA.tf, DATA.code);
      var q = cycleQueue(pool);
      S.homeQ = q[0] || pool[0] || null;
      if (S.homeQ) { var s = servedMap(); if (!s[S.homeQ.id]) { s[S.homeQ.id] = 1; save(); } }
    }
    return S.homeQ;
  }
  function pickFactFor(topic) {
    var pool0 = DATA.facts.filter(function (f) { return f.topic === topic; });
    if (!pool0.length) return null;
    var key = 'factSeen_' + topic;
    var seen = state[key] || (state[key] = []);
    var pool = pool0.filter(function (f) { return seen.indexOf(f.id) < 0; });
    if (!pool.length) { seen.length = 0; pool = pool0.slice(); }
    var pick = pool[Math.floor(Math.random() * pool.length)];
    seen.push(pick.id);
    while (seen.length > pool0.length) seen.shift();
    save();
    return pick;
  }
  function homeFacts() {
    if (!S.facts) S.facts = { HVAC: pickFactFor('HVAC'), Firefighting: pickFactFor('Firefighting') };
    return S.facts;
  }
  function factCard(fact, topic) {
    if (!fact) return '';
    return '<section class="card factcard"><div class="between" style="margin-bottom:6px">' +
        '<h2 class="sh" style="margin:0">معلومة ' + esc(topic) + '</h2>' +
        '<span class="dot only" data-t="' + esc(topic) + '"></span></div>' +
      '<p class="qtext facttitle" style="font-size:14.5px">' + richText(fact.t || '') + '</p>' +
      (fact.x ? '<p class="muted factbody" style="font-size:13.5px">' + richText(fact.x) + '</p>' : '') +
      (fact.src ? '<p class="prov">' + srcHTML(fact.src) + '</p>' : '') +
      '</section>';
  }
  function viewHome() {
    var d = state.days[today()] || { answers: 0, ok: 0, facts: 0 };
    var topics = statsByTopic();
    var weakest = Object.keys(topics).filter(function (t) { return topics[t].seen >= 3; }).sort(function (a, b) { return topics[a].pct - topics[b].pct; }).slice(0, 3);
    var due = dueItems(allItems()).length;
    var feat = pickHomeQuestion();
    var hb = homeFacts();
    var rings = ['HVAC', 'Firefighting', 'Plumbing', 'Site'].filter(function (t) {
      return allItems().some(function (i) { return i.topic === t; });
    }).map(function (t) {
      var p = topics[t] ? topics[t].pct : 0;
      return '<div class="ring">' + ring(p, topicColor(t)) + '<b class="num">' + ar(p) + '%</b><span class="lbl">' + esc(t) + '</span></div>';
    }).join('');
    view.innerHTML =
      '<section class="brief">' +
        '<div class="kpi"><b class="num">' + (d.answers || 0) + '</b><span>إجابات النهاردة</span></div>' +
        '<div class="kpi"><b class="num">' + due + '</b><span>مستحق مراجعة</span></div>' +
        '<div class="kpi"><b class="num">' + level() + '</b><span>المستوى</span></div>' +
      '</section>' +
      factCard(hb.HVAC, 'HVAC') + factCard(hb.Firefighting, 'Firefighting') +

      (feat ? '<section class="card"><div class="between" style="margin-bottom:10px"><h2 class="sh" style="margin:0">سؤال سريع</h2><span class="badge" data-t="' + esc(feat.topic) + '"><i class="dot"></i>' + esc(feat.topic) + '</span></div>' +
        '<p class="qtext">' + richText(feat.q) + '</p><p class="qsrc">' + srcHTML(feat.src) + '</p>' +
        '<details class="bitea"><summary>شوف الإجابة</summary>' +
          '<p class="biteans"><b>الإجابة: </b>' + esc((feat.opts || [])[feat.ans] || '') + '</p>' +
          (feat.why ? '<p class="muted" style="font-size:13px;margin-top:6px">' + richText(feat.why) + '</p>' : '') +
        '</details>' +
        '<button class="btn primary block" id="startQ" style="margin-top:10px">ابدأ</button></section>' : '') +
      '<section class="card tight"><div class="between"><span class="muted">الستريك</span><b class="num">' + streakDays() + ' يوم</b></div>' +
        '<div class="between"><span class="muted">التنبيه الجاي</span><b class="num">' + slotLabel(nextSlot()) + '</b></div></section>' +
      '<section class="card"><h2 class="sh">System health</h2><div class="rings">' + rings + '</div></section>' +
      (weakest.length ? '<section class="card"><h2 class="sh">أضعف النقاط</h2>' + weakest.map(function (t) {
        return '<div class="weakrow"><span class="badge" data-t="' + esc(t) + '">' + esc(t) + '</span><span class="bar"><i style="width:' + topics[t].pct + '%"></i></span><b class="num">' + topics[t].pct + '%</b></div>';
      }).join('') + '</section>' : '') +
      '<section class="card"><h2 class="sh">ابدأ بسرعة</h2><div class="quick">' +
        '<button class="btn" data-go="due">المستحق</button>' +
        '<button class="btn" data-go="random">سؤال عشوائي</button>' +
        '<button class="btn" data-nav="mistakes">أخطائي</button>' +
        '<button class="btn" data-go="code">كود</button>' +
      '</div></section>';
    var sq = $('startQ'); if (sq) sq.addEventListener('click', function () { startSession('random'); });
    Array.prototype.forEach.call(view.querySelectorAll('[data-go]'), function (b) {
      b.addEventListener('click', function () { startSession(b.getAttribute('data-go')); });
    });
    Array.prototype.forEach.call(view.querySelectorAll('[data-nav]'), function (b) {
      b.addEventListener('click', function () { route(b.getAttribute('data-nav')); });
    });
  }

  /* ---------- mistake bank ---------- */
  function viewMistakes() {
    var rows = allItems().filter(function (it) { var r = state.items[it.id]; return r && r.bad > 0 && !r.mastered; });
    rows.sort(function (a, b) { return (state.items[a.id].due || 0) - (state.items[b.id].due || 0); });
    function when(ts) {
      if (!ts) return '—';
      var d = Math.round((ts - Date.now()) / 60000);
      if (d <= 0) return 'دلوقتي';
      if (d < 60) return 'بعد ' + ar(d) + ' دقيقة';
      if (d < 1440) return 'بعد ' + ar(Math.round(d / 60)) + ' ساعة';
      return 'بعد ' + ar(Math.round(d / 1440)) + ' يوم';
    }
    view.innerHTML = '<section class="card"><div class="between" style="margin-bottom:10px"><h2 class="sh" style="margin:0">أخطائي الهندسية</h2>' +
      '<span class="badge num">' + ar(rows.length) + '</span></div>' +
      (rows.length ? rows.map(function (it) {
        var r = state.items[it.id];
        var mine = (it.kind === 'tf') ? (r.lastPick === 0 ? 'صح' : r.lastPick === 1 ? 'غلط' : null)
          : (it.opts && r.lastPick !== null && r.lastPick !== undefined && it.opts[r.lastPick] !== undefined ? it.opts[r.lastPick] : null);
        var right = (it.kind === 'tf') ? (it.ans ? 'صح' : 'غلط') : (it.opts ? it.opts[it.ans] : '');
        return '<div class="mk"><p class="q">' + richText(it.q || it.t || '') + '</p>' +
          '<div class="meta"><span class="badge" data-t="' + esc(it.topic) + '">' + esc(it.topic) + '</span>' +
          '<span>' + esc(it.d || '') + '</span><span>' + mtypeLabel(r.mtype) + '</span>' +
          '<span>غلط ' + ar(r.bad) + ' مرة</span><span>مراجعة ' + when(r.due) + '</span></div>' +
          (mine === null ? '' : '<div class="ans">إجابتك: <b class="tagbad">' + richText(mine) + '</b></div>') +
          '<div class="ans">الصح: <b class="tagok">' + richText(right) + '</b></div>' +
          '<div class="row2"><button class="btn" data-retry="' + esc(it.id) + '">ذاكرها تاني</button>' +
          '<button class="btn ghost" data-master="' + esc(it.id) + '">خلصتها</button></div></div>';
      }).join('') : '<div class="empty">مفيش أخطاء مسجلة — كمل تمرين</div>') + '</section>';
    Array.prototype.forEach.call(view.querySelectorAll('[data-retry]'), function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-retry');
        var it = allItems().filter(function (x) { return x.id === id; })[0];
        if (!it) return;
        S = { queue: [it], i: 0, item: null, picked: null, conf: '', revealed: false, correct: null, stats: { ok: 0, bad: 0 } };
        route('practice');
      });
    });
    Array.prototype.forEach.call(view.querySelectorAll('[data-master]'), function (b) {
      b.addEventListener('click', function () {
        var r = rec(b.getAttribute('data-master')); r.mastered = true; save(); viewMistakes();
      });
    });
  }

  /* ---------- practice ---------- */
  var S = { queue: [], i: 0, item: null, picked: null, conf: '', revealed: false, correct: null, stats: { ok: 0, bad: 0 }, bite: null };
  function startSession(mode) {
    var pool = DATA.mcq.concat(DATA.tf, DATA.code);
    var q = [];
    if (mode === 'due') q = dueItems(pool);
    else if (mode === 'mistakes') q = pool.filter(function (it) { var r = state.items[it.id]; return r && r.bad > 0; });
    else if (mode === 'code') q = DATA.code.slice();
    else { q = cycleQueue(pool); }
    if (!q.length) q = pool.slice();
    q = q.slice(0, 30);
    S = { queue: q, i: 0, item: null, picked: null, conf: '', revealed: false, correct: null, stats: { ok: 0, bad: 0 }, done: [], t0: Date.now() };
    route('practice');
  }
  function viewPractice() {
    if (!S.item) {
      if (!S.queue.length) {
        var bank = DATA.mcq.concat(DATA.tf, DATA.code).length;
        view.innerHTML = '<section class="card"><h2 class="sh">تمرين</h2>' +
          '<p class="muted" style="margin:0 0 10px;font-size:13px">مشيت في البنك: <b class="num">' + ar(servedCount()) + '</b> من <b class="num">' + ar(bank) + '</b></p>' +
          '<div class="quick"><button class="btn primary" data-go="due">مراجعة المستحق</button><button class="btn" data-go="random">جديد</button>' +
          '<button class="btn" data-go="mistakes">أخطائي</button><button class="btn" data-go="code">كود</button></div></section>';
        Array.prototype.forEach.call(view.querySelectorAll('[data-go]'), function (b) { b.addEventListener('click', function () { startSession(b.getAttribute('data-go')); }); });
        return;
      }
      S.item = S.queue[S.i]; S.picked = null; S.conf = ''; S.revealed = false; S.correct = null;
      if (S.item) { var sv = servedMap(); if (!sv[S.item.id]) { sv[S.item.id] = 1; save(); } }
    }
    var it = S.item;
    var body;
    if (it.kind === 'tf') {
      body = '<div class="opts">' +
        ['صح', 'غلط'].map(function (t, i) {
          return '<button class="opt" data-pick="' + i + '"><span class="k">' + (i ? 'ب' : 'أ') + '</span><span>' + t + '</span></button>';
        }).join('') + '</div>';
    } else {
      body = '<div class="opts">' + (it.opts || []).map(function (o, i) {
        return '<button class="opt" data-pick="' + i + '"><span class="k">' + 'أبجد'[i] + '</span><span>' + richText(o) + '</span></button>';
      }).join('') + '</div>';
    }
    view.innerHTML =
      '<section class="card" id="qcard">' +
        '<div class="qmeta"><span class="badge" data-t="' + esc(it.topic) + '"><i class="dot"></i>' + esc(it.topic) + '</span>' +
        (it.d ? '<span class="badge">' + esc(it.d) + '</span>' : '') +
        (it.kind === 'code' ? '<span class="badge">كود</span>' : '') +
        '<span class="badge num">' + ar(S.i + 1) + ' من ' + ar(S.queue.length) + '</span>' +
        '<span class="badge num">البنك ' + ar(servedCount()) + ' من ' + ar(DATA.mcq.concat(DATA.tf, DATA.code).length) + '</span></div>' +
        '<p class="qtext">' + richText(it.q) + '</p>' +
        '<p class="qsrc">' + [srcHTML(it.src), it.code ? esc(codeLabel(it.code)) : ''].filter(function (s) { return s && s !== ' — ص '; }).join(' — ') + '</p>' +
        body +
        '<div class="conf" id="conf"><button data-conf="sure">متأكد</button><button data-conf="unsure">مش متأكد</button><button data-conf="guess">تخمين</button></div>' +
        '<button class="btn primary block" id="reveal" disabled>شوف الإجابة</button>' +
        '<div id="fb"></div>' +
      '</section>';
    var confBox = $('conf'), revealBtn = $('reveal');
    Array.prototype.forEach.call(confBox.querySelectorAll('button'), function (b) {
      b.addEventListener('click', function () {
        S.conf = b.getAttribute('data-conf');
        Array.prototype.forEach.call(confBox.querySelectorAll('button'), function (x) { x.classList.toggle('on', x === b); });
        revealBtn.disabled = (S.picked === null || !S.conf);
      });
    });
    Array.prototype.forEach.call(view.querySelectorAll('[data-pick]'), function (b) {
      b.addEventListener('click', function () {
        if (S.revealed) return;
        S.picked = +b.getAttribute('data-pick');
        Array.prototype.forEach.call(view.querySelectorAll('[data-pick]'), function (x) { x.classList.toggle('pick', x === b); });
        revealBtn.disabled = (S.picked === null || !S.conf);
      });
    });
    revealBtn.addEventListener('click', function () { reveal(); });
  }
  function reveal() {
    var it = S.item; if (S.revealed) return;
    S.revealed = true;
    var rightIdx = it.kind === 'tf' ? (it.ans ? 0 : 1) : it.ans;
    var correct = S.picked === rightIdx;
    var numNote = null;
    if (!correct && it.kind !== 'tf') numNote = numericVerdict(it.opts[S.picked], it.opts[rightIdx]);
    var partial = (!correct && numNote && numNote.level === 'amber') ? 'partial' : null;
    gradeItem(it, partial ? 'partial' : correct, S.conf, partial, S.picked);
    if (correct) S.stats.ok++; else S.stats.bad++;
    S.done = S.done || []; S.done.push({ id: it.id, topic: it.topic, ok: correct, conf: S.conf });
    Array.prototype.forEach.call(view.querySelectorAll('[data-pick]'), function (b) {
      var i = +b.getAttribute('data-pick');
      b.disabled = true;
      if (i === rightIdx) b.classList.add('ok');
      else if (i === S.picked) b.classList.add('no');
    });
    var card = $('qcard');
    if (!correct) { card.classList.add('shake'); setTimeout(function () { card.classList.remove('shake'); }, 450); }
    var verdict = correct ? '<span class="verdict ok">صح</span>' : (partial ? '<span class="verdict amber">قريب — راجع الرقم</span>' : '<span class="verdict no">مش صح</span>');
    var why = it.why ? '<h3>ليه الإجابة دي صح</h3><p>' + richText(it.why) + '</p>' : '';
    var trap = '';
    if (it.traps) {
      if (typeof it.traps === 'string') trap = '<h3>الفخ</h3><p class="trap">' + esc(it.traps) + '</p>';
      else if (Array.isArray(it.traps)) trap = '<h3>فخاخ الاختيارات التانية</h3>' + it.traps.map(function (t) { return '<p class="trap">' + richText(typeof t === 'string' ? t : (t.t || t.note || JSON.stringify(t))) + '</p>'; }).join('');
    }
    var rightLine = '<h3>الإجابة الصح</h3><p>' + esc(it.kind === 'tf' ? (it.ans ? 'صح' : 'غلط') : it.opts[rightIdx]) + '</p>';
    var blind = (!correct && S.conf === 'sure') ? '<p class="trap">Critical blindspot — كنت متأكد وطلعت غلط. هترجعلك قريب بصيغة تانية.</p>' : '';
    $('fb').innerHTML = '<div class="fb">' + verdict + blind + rightLine + (numNote ? '<p class="trap">' + esc(numNote.note) + '</p>' : '') + why + trap +
      '<p class="prov">' + (it.ct === 'c' ? 'من الكود' : 'من الورق') + [srcHTML(it.src), it.code ? esc(codeLabel(it.code)) : ''].filter(Boolean).join(' — ') + '</p>' +
      '<button class="btn primary block" id="nextQ">' + (S.i + 1 < S.queue.length ? 'التالي' : 'خلص التمرين') + '</button></div>';
    $('reveal').hidden = true;
    $('conf').hidden = true;
    $('nextQ').addEventListener('click', function () {
      S.i++;
      if (S.i >= S.queue.length) { sessionSummary(); return; }
      S.item = S.queue[S.i]; S.picked = null; S.conf = ''; S.revealed = false;
      viewPractice();
    });
  }
  function sessionSummary() {
    var total = S.stats.ok + S.stats.bad;
    var pct = total ? Math.round(100 * S.stats.ok / total) : 0;
    var mins = Math.max(1, Math.round((Date.now() - (S.t0 || Date.now())) / 60000));
    var byT = {};
    (S.done || []).forEach(function (r) { byT[r.topic] = byT[r.topic] || { n: 0, ok: 0 }; byT[r.topic].n++; if (r.ok) byT[r.topic].ok++; });
    var blind = (S.done || []).filter(function (r) { return !r.ok && r.conf === 'sure'; }).length;
    var bars = Object.keys(byT).map(function (t) {
      var p = Math.round(100 * byT[t].ok / byT[t].n);
      return '<div class="weakrow"><span class="badge" data-t="' + esc(t) + '">' + esc(t) + '</span>' +
        '<span class="bar"><i style="width:' + p + '%"></i></span><b class="num">' + ar(byT[t].ok) + '/' + ar(byT[t].n) + '</b></div>';
    }).join('');
    view.innerHTML = '<section class="card"><h2 class="sh">خلصت التمرين</h2>' +
      '<div class="sumhead">' + ring(pct, '#8B9BFF') +
        '<div><p class="qtext" style="margin:0">' + ar(S.stats.ok) + ' صح من ' + ar(total) + '</p>' +
        '<p class="muted" style="margin:2px 0 0">' + ar(pct) + '% في ' + ar(mins) + ' دقيقة</p></div></div>' +
      (bars ? '<div style="margin-top:12px">' + bars + '</div>' : '') +
      (blind ? '<p class="trap">' + ar(blind) + ' سؤال كنت متأكد فيهم وطلعوا غلط — دول أخطر من غيرهم.</p>' : '') +
      '<div class="between" style="margin-top:12px"><span class="muted">المستحق للمراجعة دلوقتي</span><b class="num">' + ar(dueItems(allItems()).length) + '</b></div>' +
      '<div class="between"><span class="muted">الستريك</span><b class="num">' + ar(streakDays()) + ' يوم</b></div>' +
      '<button class="btn primary block" id="again" style="margin-top:12px">تمرين تاني</button>' +
      '<button class="btn block" id="toMist" style="margin-top:8px">راجع أخطائي</button></section>';
    S.queue = []; S.item = null;
    $('again').addEventListener('click', function () { startSession('due'); });
    var tm = $('toMist'); if (tm) tm.addEventListener('click', function () { route('mistakes'); });
  }

  /* ---------- library ---------- */
  var FORMULAS = [
    { n: 'Q = 1.08 × CFM × ΔT', u: 'BTU/h', use: 'الحمل المحسوس للهوا', note: 'عند مستوى البحر، 1.08 = 1.08 Btu/(h·cfm·°F)' },
    { n: 'Q = 4.5 × CFM × Δh', u: 'BTU/h', use: 'الحمل الكلي', note: 'Δh بالـ Btu/lb' },
    { n: 'GPM = BTU/h ÷ (500 × ΔT)', u: 'gpm', use: 'تصرف المية', note: '500 = 8.33 × 60' },
    { n: 'Q = 500 × GPM × ΔT', u: 'BTU/h', use: 'حمل المية', note: 'نفس المعادلة بالعكس' },
    { n: 'V = 4005 × √VP', u: 'fpm', use: 'سرعة الهوا من الضغط الديناميكي', note: 'VP بالـ in.wg' },
    { n: 'TP = SP + VP', u: 'in.wg', use: 'الضغط الكلي', note: '' },
    { n: 'Hf = 4.52 × Q^1.85 / (C^1.85 × d^4.87)', u: 'ft/100ft', use: 'Hazen-Williams', note: 'Q بالـ gpm، d بالبوصة' },
    { n: 'P = (Q × H × SG) / (3960 × η)', u: 'hp', use: 'قدرة المضخة', note: 'Q gpm، H ft' }
  ];
  function viewLibrary() {
    var topics = ['HVAC', 'Firefighting'];
    function countBy(t, kind) { return allItems().concat(DATA.facts).filter(function (i) { return i.topic === t && i.kind === kind; }).length; }
    var browse = topics.map(function (t) {
      return '<div class="librow"><div class="between"><b>' + esc(t) + '</b>' +
        '<button class="btn" data-topic="' + esc(t) + '">ابدأ</button></div>' +
        '<div class="meta"><span>MCQ ' + ar(countBy(t, 'mcq')) + '</span><span>TF ' + ar(countBy(t, 'tf')) + '</span>' +
        '<span>معلومة ' + ar(countBy(t, 'fact')) + '</span><span>مقالي ' + ar(countBy(t, 'essay')) + '</span>' +
        (countBy(t, 'code') ? '<span>كود ' + ar(countBy(t, 'code')) + '</span>' : '') + '</div></div>';
    }).join('');
    // sources fold into their documents: a document row carries the total, its section rows
    // stay hidden until he opens them, so the list opens at eleven rows instead of three hundred
    var groups = {};
    allItems().forEach(function (i) {
      if (!i.src) return;
      var head = String(i.src).split(' — ')[0].split(' · ');
      var doc = head[0].trim(), sec = (head[1] || '').trim();
      if (!groups[doc]) groups[doc] = { total: 0, secs: {} };
      groups[doc].total++;
      if (sec) groups[doc].secs[sec] = (groups[doc].secs[sec] || 0) + 1;
    });
    var srcList = '<div class="libctl"><button class="btn" id="srcExp">افتح</button>' +
        '<button class="btn ghost" id="srcCol">اقفل</button></div><div class="srclist">' +
      Object.keys(groups).sort().map(function (d) {
        var g = groups[d], secs = Object.keys(g.secs).sort();
        return '<div class="srcgrp"><div class="weakrow srcdoc"><span class="muted" style="font-size:13px"><bdi dir="ltr">' + esc(d) + '</bdi></span>' +
          '<b class="num">' + ar(g.total) + '</b></div>' +
          secs.map(function (x) {
            return '<div class="weakrow srcsec" hidden><span class="muted" style="font-size:13px;padding-inline-start:14px"><bdi dir="ltr">' +
              esc(d + ' · ' + x) + '</bdi></span><b class="num">' + ar(g.secs[x]) + '</b></div>';
          }).join('') + '</div>';
      }).join('') + '</div>';
    view.innerHTML = '<section class="card" id="browse"><h2 class="sh">تصفح المكتبة</h2>' + browse + '</section>' +
      '<section class="card" id="srcCard"><h2 class="sh">من الملفات</h2>' + srcList + '</section>' +
      '<section class="card"><h2 class="sh">بنك المعادلات</h2>' +
      FORMULAS.map(function (f) {
        return '<div class="weakrow" style="align-items:flex-start"><div><b class="num">' + esc(f.n) + '</b><div class="muted" style="font-size:12.5px">' + esc(f.use) + (f.note ? ' — ' + esc(f.note) : '') + '</div></div></div>';
      }).join('') + '</section>' +
      '<section class="card"><h2 class="sh">بحث في المحتوى</h2><input id="q" class="btn block" style="text-align:start;font-weight:400" placeholder="اكتب كلمة..."></section>' +
      '<section id="res"></section>';
    Array.prototype.forEach.call(view.querySelectorAll('[data-topic]'), function (b) {
      b.addEventListener('click', function () {
        var t = b.getAttribute('data-topic');
        S = { queue: allItems().filter(function (i) { return i.topic === t && i.kind !== 'essay'; }).slice(0, 30),
              i: 0, item: null, picked: null, conf: '', revealed: false, correct: null, stats: { ok: 0, bad: 0 } };
        route('practice');
      });
    });
    var exp = $('srcExp'), col = $('srcCol');
    function fold(open) {
      Array.prototype.forEach.call(view.querySelectorAll('.srcsec'), function (r) { r.hidden = !open; });
      Array.prototype.forEach.call(view.querySelectorAll('.srcgrp'), function (r) { r.classList.toggle('open', open); });
      if (exp) exp.classList.toggle('on', open);
      if (col) col.classList.toggle('on', !open);
      try { state.srcOpen = open; save(); } catch (e) {}
    }
    if (exp) exp.addEventListener('click', function () { fold(true); });
    if (col) col.addEventListener('click', function () { fold(false); });
    fold(!!state.srcOpen);
    $('q').addEventListener('input', function () {
      var s = this.value.trim();
      if (s.length < 2) { $('res').innerHTML = ''; return; }
      var hits = allItems().filter(function (it) { return (it.q || it.t || '').indexOf(s) >= 0; }).slice(0, 12);
      $('res').innerHTML = '<section class="card"><h2 class="sh">' + hits.length + ' نتيجة</h2>' + (hits.length ? hits.map(function (h) {
        return '<div class="weakrow"><span class="badge" data-t="' + esc(h.topic) + '">' + esc(h.topic) + '</span><span class="muted" style="font-size:13px">' + esc((h.q || h.t || '').slice(0, 70)) + '</span></div>';
      }).join('') : '<div class="empty">مفيش نتايج</div>') + '</section>';
    });
  }

  /* ---------- progress ---------- */
  function viewProgress() {
    var t = statsByTopic();
    var rows = Object.keys(t).sort(function (a, b) { return t[a].pct - t[b].pct; });
    var mistakes = allItems().filter(function (it) { var r = state.items[it.id]; return r && r.bad > 0; });
    var blinds = allItems().filter(function (it) { var r = state.items[it.id]; return r && r.blind > 0; });
    view.innerHTML =
      '<section class="card"><h2 class="sh">خريطة المهارات</h2>' +
        (rows.length ? rows.map(function (k) {
          return '<div class="weakrow"><span class="badge" data-t="' + esc(k) + '">' + esc(k) + '</span><span class="bar"><i style="width:' + t[k].pct + '%"></i></span><b class="num">' + t[k].pct + '%</b></div>';
        }).join('') : '<div class="empty">لسه مفيش بيانات — ابدأ تمرين</div>') +
      '</section>' +
      '<section class="card"><h2 class="sh">بنك الأخطاء</h2>' +
        '<div class="between"><span class="muted">أسئلة غلطت فيها</span><b class="num">' + mistakes.length + '</b></div>' +
        '<button class="btn block" id="toBank" style="margin-top:10px">افتح بنك الأخطاء</button>' +
        '<div class="between"><span class="muted">Critical blindspots</span><b class="num">' + blinds.length + '</b></div>' +
        '<div class="between"><span class="muted">مستحق مراجعة</span><b class="num">' + dueItems(allItems()).length + '</b></div>' +
      '</section>';
    var tb = $('toBank'); if (tb) tb.addEventListener('click', function () { route('mistakes'); });
  }

  /* ---------- the Android wrapper's notification bridge ---------- */
  function bridge() { return (window.MepApp && typeof window.MepApp.notifySchedule === 'function') ? window.MepApp : null; }
  function permState() {
    var b = bridge();
    if (b) {
      // notifyPermission blocks the page while the system prompt is up: never call it on render
      return String(state.permCache || 'unknown');
    }
    if (!('Notification' in window)) return 'unsupported';
    return Notification.permission;
  }
  function askPermission() {
    var b = bridge();
    if (!b) return null;
    var p = 'unknown';
    try { p = String(b.notifyPermission() || 'unknown'); } catch (e) { p = 'unknown'; }
    state.permCache = p; save();
    return p;
  }
  function remEnabled() {
    var b = bridge();
    if (b && typeof b.notifyEnabled === 'function') { try { return String(b.notifyEnabled()) === 'true'; } catch (e) {} }
    return !!rem().on;
  }
  function syncSchedule() {
    var b = bridge(); if (!b) return null;
    try {
      var r = rem();
      if (!r.on) { b.notifySchedule(''); return 'ok'; }
      var list = r.slots.slice().sort(function (x, y) { return x - y; }).map(function (h) { return (h < 10 ? '0' : '') + h + ':00'; }).join(',');
      return String(b.notifySchedule(list) || '');
    } catch (e) { return 'error'; }
  }

  /* ---------- profile ---------- */
  function viewProfile() {
    var perm = permState();
    var permLabel = perm === 'granted' ? 'مفعّل' : perm === 'denied' ? 'مرفوض — افتح الإعدادات' : perm === 'unsupported' ? 'مش متاح هنا' : 'اسمح';
    view.innerHTML = '<section class="card"><h2 class="sh">الإعدادات</h2>' +
      '<div class="row"><span>الوضع</span><span class="seg" role="group" aria-label="الوضع">' +
        '<button class="segb' + (state.theme !== 'light' ? ' on' : '') + '" data-theme="dark">ليلي</button>' +
        '<button class="segb' + (state.theme === 'light' ? ' on' : '') + '" data-theme="light">نهاري</button></span></div>' +
      '<div class="row"><span>الحركة</span><span class="seg" role="group" aria-label="الحركة">' +
        '<button class="segb' + (state.motion !== 'reduced' ? ' on' : '') + '" data-motion="full">عادي</button>' +
        '<button class="segb' + (state.motion === 'reduced' ? ' on' : '') + '" data-motion="reduced">مقلل</button></span></div>' +
      '<div class="row"><span>XP</span><b class="num">' + (state.xp || 0) + '</b></div>' +
      '<div class="row"><span>إذن النظام للتنبيهات</span><button class="btn" id="nt">' + permLabel + '</button></div>' +
      '<div class="muted" style="font-size:13px;margin:2px 0 8px">التنبيه بيوصلك بنص السؤال نفسه، مش بدعوة تفتح التطبيق.</div>' +
      '<button class="btn block" id="ntTest" style="margin:10px 0">جرّب تنبيه</button></section>' +
      '<section class="card"><h2 class="sh">مواعيد التنبيه</h2>' +
        '<div class="between" style="padding:8px 0"><span>تنبيهات التطبيق</span><button class="btn" id="ron">' + (remEnabled() ? 'شغّال' : 'مقفول') + '</button></div>' +
        '<div class="muted" style="font-size:13px;margin:2px 0 10px">من ساعة لـ 4 مرات في اليوم. الساعة اللي مفيش فيها حاجة مستحقة بتجيب أضعف نقطة عندك، أو معلومة اليوم.</div>' +
        rem().slots.slice(0, 4).map(function (h, i) {
          var opts = '';
          for (var k = 0; k < 24; k++) opts += '<option value="' + k + '"' + (k === h ? ' selected' : '') + '>' + (k < 10 ? '0' : '') + k + ':00</option>';
          return '<div class="between" style="padding:6px 0"><span>المرة ' + ar(i + 1) + '</span>' +
            '<select class="tin num" data-i="' + i + '">' + opts + '</select></div>';
        }).join('') +
        (rem().slots.length < 4 ? '<button class="btn block" id="radd" style="margin-top:8px">زوّد مرة</button>' : '') +
        (rem().slots.length > 1 ? '<button class="btn block" id="rdel" style="margin-top:8px">اشيل آخر مرة</button>' : '') +
        '<div class="between" style="padding:10px 0 8px"><span>إيقاف مؤقت</span><button class="btn" id="rpause">' + (rem().paused ? 'متوقف — رجّعه' : 'وقّف') + '</button></div>' +
        '<div class="between" style="padding:8px 0"><span>ساعات الهدوء</span><button class="btn" id="rquiet">' + (rem().quiet ? (ar(rem().quietFrom) + ':00 — ' + ar(rem().quietTo) + ':00') : 'مقفولة') + '</button></div>' +
      '</section>' +
      '<section class="card"><button class="btn block" id="rs">مسح التقدم</button></section>';
    Array.prototype.forEach.call(view.querySelectorAll('[data-theme]'), function (b) {
      b.addEventListener('click', function () { state.theme = b.getAttribute('data-theme'); save(); applyTheme(); viewProfile(); });
    });
    Array.prototype.forEach.call(view.querySelectorAll('[data-motion]'), function (b) {
      b.addEventListener('click', function () { state.motion = b.getAttribute('data-motion'); save(); applyTheme(); viewProfile(); });
    });
    var nt = $('nt');
    if (nt) nt.addEventListener('click', function () {
      var b = bridge();
      if (b) {
        var p = askPermission();
        if (p !== 'granted' && typeof b.notifyOpenSettings === 'function') { try { b.notifyOpenSettings(); } catch (e) {} }
        viewProfile();
        toast(p === 'granted' ? 'التنبيهات مفعّلة' : 'فعّل التنبيهات من إعدادات التطبيق');
        return;
      }
      if (!('Notification' in window)) { toast('التنبيهات مش متاحة على المتصفح ده'); return; }
      Notification.requestPermission().then(function (p) { viewProfile(); toast(p === 'granted' ? 'التنبيهات مفعّلة' : 'لازم تسمح بالتنبيهات من إعدادات المتصفح'); });
    });
    var ntTest = $('ntTest');
    if (ntTest) ntTest.addEventListener('click', function () {
      var b = bridge();
      if (b) {
        var r = 'error';
        try { r = String(b.notifyTest() || ''); } catch (e) {}
        toast(r === 'ok' ? 'اتبعت تنبيه تجريبي' : 'التنبيهات مش مفعّلة — اسمح بيها الأول');
        return;
      }
      fireNotification();
    });
    var ron = $('ron');
    if (ron) ron.addEventListener('click', function () { rem().on = !rem().on; save(); syncSchedule(); viewProfile(); });
    var tin = view.querySelectorAll('.tin');
    Array.prototype.forEach.call(tin, function (sel) {
      sel.addEventListener('change', function () {
        var h = parseInt(sel.value, 10);
        if (isNaN(h)) return;
        var i = parseInt(sel.getAttribute('data-i'), 10);
        rem().slots[i] = h; rem().slots = slots(); save(); syncSchedule(); viewProfile();
      });
    });
    var radd = $('radd');
    if (radd) radd.addEventListener('click', function () {
      var s = rem().slots.slice(); var cand = [6, 14, 21, 0, 9, 18, 12, 7];
      for (var i = 0; i < cand.length; i++) if (s.indexOf(cand[i]) < 0) { s.push(cand[i]); break; }
      rem().slots = s.slice(0, 4); save(); syncSchedule(); viewProfile();
    });
    var rdel = $('rdel');
    if (rdel) rdel.addEventListener('click', function () { rem().slots = slots().slice(0, -1); save(); syncSchedule(); viewProfile(); });
    var rp = $('rpause');
    if (rp) rp.addEventListener('click', function () { rem().paused = !rem().paused; save(); viewProfile(); });
    var rq = $('rquiet');
    if (rq) rq.addEventListener('click', function () {
      var r = rem();
      if (!r.quiet) { r.quiet = true; } else if (r.quietFrom === 23) { r.quietFrom = 0; r.quietTo = 5; } else { r.quiet = false; }
      save(); viewProfile();
    });
    $('rs').addEventListener('click', function () { if (confirm('مسح كل التقدم؟')) { state = { theme: state.theme, motion: state.motion, items: {}, days: {}, xp: 0, tab: 'home', answers: 0, reminders: rem() }; save(); route('home'); } });
  }

  /* ---------- notifications carry the question itself ---------- */
  function nextQuestionPayload() {
    var pick = pickReminderItem();
    if (!pick) return null;
    if (pick.kind === 'bite') return { title: 'معلومة جديدة يا مهندس', body: pick.bite.title + ' — ' + pick.bite.q, bite: pick.bite, biteId: pick.bite.id };
    var it = pick.item;
    return { title: 'سؤال سريع يا مهندس', body: String(it.q).slice(0, 160), item: it };
  }
  // opening from a reminder lands on that exact card, not the home screen
  function openPending() {
    var r = rem();
    if (!r.pending) return false;
    var id = r.pending; r.pending = null; save();
    if (id.indexOf('bite:') === 0) { route('home'); return true; }
    var it = allItems().filter(function (x) { return x.id === id; })[0];
    if (!it) return false;
    S = { queue: [it], i: 0, item: null, picked: null, conf: '', revealed: false, correct: null, stats: { ok: 0, bad: 0 } };
    route('practice');
    return true;
  }
  function fireNotification() {
    var p = nextQuestionPayload();
    if (!p) { toast('مفيش سؤال جاهز'); return; }
    if (!('Notification' in window) || Notification.permission !== 'granted') { toast('فعّل التنبيهات الأول'); return; }
    try {
      var tag = 'mep-' + (p.item ? p.item.id : 'bite:' + p.biteId);
      var n = new Notification(p.title, { body: p.body, tag: tag, actions: [{ action: 'open', title: 'افتح السؤال' }] });
      var rid = p.item ? p.item.id : ('bite:' + p.biteId);
      n.onclick = function () {
        window.focus();
        if (rid) { rem().pending = rid; save(); openPending(); } else { startSession('due'); }
      };
    } catch (e) { toast('التنبيهات مش مدعومة هنا'); }
  }

  /* ---------- boot ---------- */
  function boot() {
    applyTheme();
    $('themeBtn').addEventListener('click', function () { state.theme = state.theme === 'light' ? 'dark' : 'light'; save(); applyTheme(); });
    var bell = $('bellBtn');
    if (bell) bell.addEventListener('click', function () { route('profile'); });
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (b) {
      b.addEventListener('click', function () { route(b.getAttribute('data-tab')); });
    });
    var chip = $('lvlChip'); if (chip) chip.textContent = 'Lv ' + ar(level());
    view.innerHTML = '<section class="card"><div class="skel" style="width:60%"></div><div class="skel"></div><div class="skel" style="width:80%"></div></section>';
    loadData().then(function () {
      if (chip) chip.textContent = 'Lv ' + ar(level());
      syncSchedule();
      if (!openPending()) route(state.tab || 'home');
    }).catch(function (e) {
      view.innerHTML = '<section class="card"><h2 class="sh">تعذر التحميل</h2><p class="muted">' + esc(e.message) + '</p><button class="btn" onclick="location.reload()">حاول تاني</button></section>';
    });
  }
  if (document.readyState === 'complete' || document.readyState === 'interactive') boot();
  else document.addEventListener('DOMContentLoaded', boot);
  window.__mep = { DATA: DATA, state: state, route: route, startSession: startSession, pick: pickReminderItem, stats: statsByTopic, all: allItems, sess: function () { return S; }, numericVerdict: numericVerdict, mistakeType: mistakeType, richText: richText };
})();
