(function () {
  'use strict';
  var DAY = 86400000;
  var TZ = 'Africa/Cairo';
  var KEY = 'mep-daily-v4';
  var SLOTS = [
    { h: 0,  label: '١٢ بالليل', short: '00:00' },
    { h: 5,  label: '٥ الصبح',   short: '05:00' },
    { h: 14, label: '٢ الظهر',   short: '14:00' },
    { h: 21, label: '٩ بالليل',  short: '21:00' }
  ];
  var KEYS = ['أ', 'ب', 'ج', 'د'];

  // Deterministic option order per question: same order every session,
  // same order in the app and in any export, but not the stored order.
  function hashId(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function mix32(s) {
    var h = hashId(s);
    h ^= h >>> 15; h = Math.imul(h, 2246822507);
    h ^= h >>> 13; h = Math.imul(h, 3266489909);
    h ^= h >>> 16; return h >>> 0;
  }
  function present(q) {
    if (!q || !q.o || !q.o.length) return q;
    var n = q.o.length, idx = [], k;
    for (k = 0; k < n; k++) idx.push(k);
    for (k = n - 1; k > 0; k--) {
      var j = mix32(String(q.id || q.q) + '#' + k) % (k + 1), t = idx[k]; idx[k] = idx[j]; idx[j] = t;
    }
    var out = [];
    for (k = 0; k < n; k++) out.push(q.o[idx[k]]);
    var ai = idx.indexOf(q.a);
    return { id: q.id, topic: q.topic, d: q.d, q: q.q, o: out, a: ai < 0 ? 0 : ai, r: q.r, src: q.src };
  }
  var $ = function (id) { return document.getElementById(id); };

  function cairoParts(d) {
    var f = new Intl.DateTimeFormat('en-GB', {
      timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false
    });
    var o = {};
    f.formatToParts(d || new Date()).forEach(function (p) { o[p.type] = p.value; });
    return o;
  }
  function ymd(o) { return o.year + '-' + o.month + '-' + o.day; }
  function dayNumber(s) { return Math.floor(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / DAY); }
  function currentSlot(hour) { var s = 0; for (var i = 0; i < SLOTS.length; i++) if (hour >= SLOTS[i].h) s = i; return s; }
  function arNum(n) { try { return new Intl.NumberFormat('ar-EG').format(n); } catch (e) { return String(n); } }
  function arabicDate(d) {
    try { return new Intl.DateTimeFormat('ar-EG', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(d || new Date()); }
    catch (e) { return ymd(cairoParts()); }
  }

  var AR_DIAC = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
  var STOP = {};
  ('من في على عن الى إلى مع هذا هذه ذلك التي الذي كل بعد قبل بين عند حتى أو و ثم كما ما لا ان أن إن كان كانت يكون تكون هو هي هم لكن بل قد لقد غير مثل حسب خلال ضمن أي اي كمان برضه ده دي دا').split(' ').forEach(function (w) { STOP[w] = 1; });
  ('the and for with that this from into than then are was were will can not but its their there which when what how all any one two also use used using per each').split(' ').forEach(function (w) { STOP[w] = 1; });
  var SYN = {
    'pump': 'pump', 'مضخه': 'pump', 'مضخة': 'pump', 'مضخات': 'pump',
    'chiller': 'chiller', 'شيلر': 'chiller',
    'duct': 'duct', 'دكت': 'duct', 'دكتات': 'duct',
    'fan': 'fan', 'مروحه': 'fan', 'مروحة': 'fan', 'مراوح': 'fan',
    'coil': 'coil', 'كويل': 'coil',
    'air': 'air', 'هوا': 'air', 'الهوا': 'air', 'هواء': 'air',
    'water': 'water', 'ميه': 'water', 'مياه': 'water', 'ماء': 'water',
    'pressure': 'pressure', 'ضغط': 'pressure',
    'flow': 'flow', 'تصريف': 'flow', 'تدفق': 'flow',
    'heat': 'heat', 'حراره': 'heat', 'حرارة': 'heat',
    'temp': 'temp', 'temperature': 'temp', 'درجه': 'temp', 'درجة': 'temp',
    'valve': 'valve', 'صمام': 'valve', 'محبس': 'valve',
    'pipe': 'pipe', 'ماسوره': 'pipe', 'ماسورة': 'pipe', 'مواسير': 'pipe',
    'sprinkler': 'sprinkler', 'رشاش': 'sprinkler', 'رشاشات': 'sprinkler',
    'fire': 'fire', 'حريق': 'fire', 'حريق.': 'fire',
    'load': 'load', 'حمل': 'load', 'احمال': 'load', 'أحمال': 'load',
    'system': 'system', 'نظام': 'system', 'سيستم': 'system',
    'efficiency': 'eff', 'كفاءه': 'eff', 'كفاءة': 'eff',
    'cost': 'cost', 'تكلفه': 'cost', 'تكلفة': 'cost'
  };

  function norm(s) {
    if (!s) return '';
    return String(s).toLowerCase()
      .replace(AR_DIAC, '')
      .replace(/[\u0623\u0625\u0622]/g, '\u0627')
      .replace(/\u0649/g, '\u064A')
      .replace(/\u0629/g, '\u0647')
      .replace(/\u0624/g, '\u0648')
      .replace(/\u0626/g, '\u064A')
      .replace(/[\u060C\u061B\u061F\u066B\u066C.,;:!?()\[\]{}\"'\u00AB\u00BB\/\\|\-_+=*&%$#@~`^<>]/g, ' ');
  }
  var PREFIX = ['\u0648\u0627\u0644', '\u0628\u0627\u0644', '\u0643\u0627\u0644', '\u0641\u0627\u0644', '\u0644\u0644', '\u0627\u0644'];
  function stripPrefix(w) {
    var changed = true;
    while (changed) {
      changed = false;
      for (var i = 0; i < PREFIX.length; i++) {
        if (w.indexOf(PREFIX[i]) === 0 && w.length - PREFIX[i].length >= 3) { w = w.slice(PREFIX[i].length); changed = true; break; }
      }
    }
    if (w.length >= 4 && '\u0648\u0641\u0628\u0643\u0644'.indexOf(w.charAt(0)) >= 0) w = w.slice(1);
    return w;
  }
  function tokens(s) {
    var out = [];
    norm(s).split(/\s+/).forEach(function (w) {
      if (!w) return;
      w = stripPrefix(w);
      if (SYN[w]) w = SYN[w];
      if (STOP[w]) return;
      if (/^[0-9]/.test(w)) { out.push(w); return; }
      if (w.length < 3) return;
      out.push(w);
    });
    return out;
  }
  function coverage(answer, essay) {
    var at = {};
    tokens(answer).forEach(function (t) { at[t] = 1; });
    var total = 0, hit = 0, marks = [];
    essay.ans.forEach(function (line, i) {
      var bt = tokens(line);
      var uniq = {};
      bt.forEach(function (t) { uniq[t] = 1; });
      var keys = Object.keys(uniq);
      if (keys.length < 2) { marks.push(null); return; }
      total++;
      var m = 0;
      keys.forEach(function (k) { if (at[k]) m++; });
      var ratio = m / keys.length;
      var ok = m >= 2 && (ratio >= 0.4 || m >= 3);
      if (ok) hit++;
      marks.push(ok);
    });
    if (!total) return null;
    return { pct: Math.round(100 * hit / total), marks: marks };
  }

  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || { slots: {} }; } catch (e) { return { slots: {} }; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

  var state = load();
  var now = cairoParts();
  var today = ymd(now);
  var slotNow = currentSlot(parseInt(now.hour, 10) % 24);
  var day = dayNumber(today);
  var bank = null;
  var view = slotNow;
  var practice = { topic: 'all', kind: 'all', current: null, currentKind: 'mcq', answered: false };
  var MENU = [
    ['today', 'النهاردة', '3 CARDS'],
    ['mcq', 'أسئلة اختيار', 'MCQ'],
    ['tf', 'صح / غلط', 'TRUE / FALSE'],
    ['essay', 'أسئلة مقالية', 'ESSAY'],
    ['all', 'تمرين حر', 'MIXED']
  ];

  function seqOf(s) { return day * SLOTS.length + s; }
  function pick(arr, seed, prime) { return arr[((seed * prime) % arr.length + arr.length) % arr.length]; }
  function pairFor(s) {
    var seq = seqOf(s);
    return {
      seq: seq,
      mcq: present(pick(bank.mcq, seq, 7919)),
      tf: pick(bank.tf, seq, 5077),
      essay: pick(bank.essay, seq, 6271)
    };
  }
  function recOf(key) { return state.slots[key] || {}; }
  function putRec(key, rec) { state.slots[key] = rec; save(); }

  function streak() {
    var n = 0, d = day;
    var has = function (dn) {
      for (var s = 0; s < SLOTS.length; s++) if (state.slots[String(dn * SLOTS.length + s)]) return true;
      return false;
    };
    if (!has(d)) d -= 1;
    while (has(d)) { n++; d--; }
    return n;
  }
  function totals() {
    var right = 0, done = 0;
    for (var k in state.slots) {
      var r = state.slots[k];
      if (r.mcqOk === true) right++;
      if (r.tfOk === true) right++;
      if (r.mcqOk === true || r.mcqOk === false) done++;
      if (r.tfOk === true || r.tfOk === false) done++;
    }
    return { right: right, done: done };
  }

  function renderTop() {
    var s = streak();
    var chip = $('streakChip');
    chip.hidden = s < 1;
    if (s >= 1) chip.textContent = arNum(s) + (s === 1 ? ' يوم متواصل' : (s === 2 ? ' يومان متواصلان' : ' أيام متواصلة'));
    $('dateBar').textContent = arabicDate();
    var t = totals();
    $('foot').textContent = t.done ? 'إجابات MCQ صح: ' + arNum(t.right) + ' من ' + arNum(t.done) : '';
    renderSlots();
  }

  function renderSlots() {
    var box = $('slots');
    box.innerHTML = '';
    SLOTS.forEach(function (sl, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'slot';
      var rec = recOf(String(seqOf(i)));
      if (i === view) b.className += ' on';
      else if (rec.done) b.className += ' done';
      var b1 = document.createElement('b'); b1.textContent = sl.short;
      var b2 = document.createElement('small'); b2.textContent = sl.label;
      b.appendChild(b1); b.appendChild(b2);
      b.addEventListener('click', function () { view = i; renderDaily(); });
      box.appendChild(b);
    });
  }

  function badge(el, text, cls) {
    el.textContent = text;
    el.className = 'badge ' + cls;
    if (cls.indexOf('diff') === 0) el.setAttribute('data-d', text);
    else el.setAttribute('data-t', text);
  }

  function renderDaily() {
    $('menu').hidden = true;
    $('practice').hidden = true;
    $('practiceBtn').hidden = false;
    $('slots').hidden = false;
    $('slotNote').hidden = false;
    var p = pairFor(view);
    var rec = recOf(String(p.seq));
    $('mcqCard').hidden = false;
    $('essayCard').hidden = false;
    $('doneCard').hidden = true;
    $('slotNote').textContent = 'الساعة ' + SLOTS[view].label + (view === slotNow ? ' — الدورة الحالية' : ' — دورة سابقة');

    badge($('mcqTopic'), p.mcq.topic, 'topic');
    badge($('mcqDiff'), p.mcq.d, 'diff');
    $('mcqQ').textContent = p.mcq.q;
    $('mcqSrc').textContent = 'المصدر: ' + (p.mcq.src || '');
    var opts = $('mcqOpts');
    opts.innerHTML = '';
    p.mcq.o.forEach(function (text, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'opt';
      var k = document.createElement('span'); k.className = 'k'; k.textContent = KEYS[i];
      var s = document.createElement('span'); s.textContent = text;
      b.appendChild(k); b.appendChild(s);
      b.addEventListener('click', function () { answerDaily(p, i); });
      opts.appendChild(b);
    });
    var answered = rec.mcq === p.mcq.id;
    $('mcqAns').hidden = true;
    $('mcqNext').hidden = !answered;
    if (answered) { paint($('mcqOpts'), p.mcq, rec.pick); showReason($('mcqAns'), p.mcq, rec); }

    $('tfCard').hidden = false;
    badge($('tfTopic'), p.tf.topic, 'topic');
    badge($('tfDiff'), p.tf.d, 'diff');
    $('tfQ').textContent = p.tf.q;
    $('tfSrc').textContent = 'المصدر: ' + (p.tf.src || '');
    var topts = $('tfOpts');
    topts.innerHTML = '';
    ['صح', 'غلط'].forEach(function (txt, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'opt';
      var k = document.createElement('span'); k.className = 'k'; k.textContent = i === 0 ? 'أ' : 'ب';
      var sp = document.createElement('span'); sp.textContent = txt;
      b.appendChild(k); b.appendChild(sp);
      b.addEventListener('click', function () { answerTF(p, i); });
      topts.appendChild(b);
    });
    var tfAnswered = rec.tf === p.tf.id;
    $('tfAns').hidden = true;
    $('tfNext').hidden = !tfAnswered;
    if (tfAnswered) {
      var tfKids = $('tfOpts').children;
      var correctIdx = p.tf.a ? 0 : 1;
      for (var ti = 0; ti < tfKids.length; ti++) {
        tfKids[ti].disabled = true;
        if (ti === correctIdx) tfKids[ti].classList.add('correct');
        else if (ti === rec.tfPick) tfKids[ti].classList.add('wrong');
      }
      $('tfAns').hidden = false;
      $('tfAns').innerHTML = '';
      var vv = document.createElement('div');
      vv.className = 'verdict ' + (rec.tfOk ? 'ok' : 'no');
      vv.textContent = rec.tfOk ? 'صح ✓' : 'الإجابة الصح: ' + (p.tf.a ? 'صح' : 'غلط');
      var hh = document.createElement('h3'); hh.textContent = 'ليه؟';
      var pq = document.createElement('p'); pq.textContent = p.tf.r;
      $('tfAns').appendChild(vv); $('tfAns').appendChild(hh); $('tfAns').appendChild(pq);
    }

    badge($('esTopic'), p.essay.topic, 'topic');
    badge($('esDiff'), p.essay.d, 'diff');
    $('esQ').textContent = p.essay.q;
    $('esSrc').textContent = 'المصدر: ' + (p.essay.src || '');
    var w = $('esWrite');
    w.value = rec.written || '';
    w.disabled = false;
    $('esSaved').textContent = rec.written ? 'محفوظ على جهازك' : '';
    $('esAns').hidden = true;
    var esDone = rec.essay === p.essay.id;
    $('esReveal').hidden = esDone;
    var typed = (rec.written || '').trim().length >= 10;
    $('esReveal').disabled = !typed;
    $('esReveal').classList.toggle('off', !typed);
    $('esDone').hidden = !esDone;
    if (esDone) { renderEssayAnswer($('esAns'), p.essay, String(p.seq), false); $('esDone').hidden = false; }
    renderTop();
  }

  function paint(box, q, chosen) {
    var kids = box.children;
    for (var i = 0; i < kids.length; i++) {
      kids[i].disabled = true;
      if (i === q.a) kids[i].classList.add('correct');
      else if (i === chosen) kids[i].classList.add('wrong');
    }
  }

  function showReason(box, q, rec) {
    box.hidden = false;
    box.innerHTML = '';
    var v = document.createElement('div');
    if (rec.mcqOk === true) { v.className = 'verdict ok'; v.textContent = 'صح ✓'; }
    else if (rec.mcqOk === false) { v.className = 'verdict no'; v.textContent = 'الإجابة الصح: ' + KEYS[q.a]; }
    if (v.textContent) box.appendChild(v);
    var h = document.createElement('h3'); h.textContent = 'الإجابة الصح: ' + KEYS[q.a] + ' — ' + q.o[q.a];
    var p1 = document.createElement('p'); p1.textContent = q.r;
    box.appendChild(h); box.appendChild(p1);
  }

  function answerDaily(p, i) {
    var key = String(p.seq);
    var rec = recOf(key);
    if (rec.mcq === p.mcq.id) return;
    rec.mcq = p.mcq.id; rec.pick = i; rec.mcqOk = (i === p.mcq.a);
    putRec(key, rec);
    paint($('mcqOpts'), p.mcq, i);
    showReason($('mcqAns'), p.mcq, rec);
    $('mcqNext').hidden = false;
    renderTop();
    if (navigator.vibrate) navigator.vibrate(rec.mcqOk ? 12 : [10, 55, 10]);
  }

  function answerTF(p, i) {
    var key = String(p.seq);
    var rec = recOf(key);
    if (rec.tf === p.tf.id) return;
    var correct = p.tf.a ? 0 : 1;
    rec.tf = p.tf.id; rec.tfPick = i; rec.tfOk = (i === correct);
    putRec(key, rec);
    var kids = $('tfOpts').children;
    for (var k = 0; k < kids.length; k++) {
      kids[k].disabled = true;
      if (k === correct) kids[k].classList.add('correct');
      else if (k === i) kids[k].classList.add('wrong');
    }
    var box = $('tfAns');
    box.hidden = false; box.innerHTML = '';
    var v = document.createElement('div');
    v.className = 'verdict ' + (rec.tfOk ? 'ok' : 'no');
    v.textContent = rec.tfOk ? 'صح ✓' : 'الإجابة الصح: ' + (p.tf.a ? 'صح' : 'غلط');
    var h3 = document.createElement('h3'); h3.textContent = 'ليه؟';
    var pp = document.createElement('p'); pp.textContent = p.tf.r;
    box.appendChild(v); box.appendChild(h3); box.appendChild(pp);
    $('tfNext').hidden = false;
    renderTop();
    if (navigator.vibrate) navigator.vibrate(rec.tfOk ? 12 : [10, 55, 10]);
  }

  function renderEssayAnswer(box, e, key, record, cov) {
    box.hidden = false;
    box.innerHTML = '';
    if (cov) {
      var pctEl = document.createElement('div');
      pctEl.className = 'pct';
      pctEl.textContent = 'قرب إجابتك من الإجابة النموذجية: ' + arNum(cov.pct) + '%';
      box.appendChild(pctEl);
      var note0 = document.createElement('p');
      note0.className = 'hint';
      note0.textContent = 'النسبة دي بتقيس تغطية النقاط الأساسية في الإجابة النموذجية، مش حكم على الصياغة. لو قصدك صح بكلامك، اعتبرها صح.';
      box.appendChild(note0);
    }
    var h = document.createElement('h3'); h.textContent = 'الإجابة النموذجية — علّم على اللي كتبته';
    box.appendChild(h);
    var rec = recOf(key);
    e.ans.forEach(function (line, i) {
      var lab = document.createElement('label');
      lab.className = 'check';
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = (rec.ticks && typeof rec.ticks[i] !== 'undefined') ? !!rec.ticks[i] : !!(cov && cov.marks && cov.marks[i]);
      cb.addEventListener('change', function () {
        var r = recOf(key);
        r.ticks = r.ticks || {};
        r.ticks[i] = cb.checked;
        putRec(key, r);
      });
      var sp = document.createElement('span'); sp.textContent = line;
      lab.appendChild(cb); lab.appendChild(sp);
      box.appendChild(lab);
    });
    var note = document.createElement('p');
    note.className = 'hint';
    note.textContent = 'التقييم بتقديرك — مفيش تصحيح آلي، ومفيش X أحمر. لو عايز رأيي في إجابتك ابعتلي هي في الشات.';
    box.appendChild(note);
    var rates = document.createElement('div');
    rates.className = 'rates';
    [['ok', 'صح'], ['partial', 'ناقص'], ['no', 'غلط']].forEach(function (pair) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'rate' + (rec.rate === pair[0] ? ' on' : '');
      b.setAttribute('data-r', pair[0]);
      b.textContent = pair[1];
      b.addEventListener('click', function () {
        var r = recOf(key);
        r.rate = pair[0];
        putRec(key, r);
        var all = rates.querySelectorAll('.rate');
        for (var j = 0; j < all.length; j++) all[j].classList.remove('on');
        b.classList.add('on');
        renderTop();
      });
      rates.appendChild(b);
    });
    box.appendChild(rates);
    if (record) {
      var r2 = recOf(key);
      r2.essay = e.id;
      putRec(key, r2);
      renderTop();
    }
  }

  function finishDaily() {
    var key = String(seqOf(view));
    var rec = recOf(key);
    rec.done = true; putRec(key, rec);
    $('mcqCard').hidden = true;
    $('tfCard').hidden = true;
    $('essayCard').hidden = true;
    $('doneCard').hidden = false;
    var t = totals();
    $('doneMsg').textContent = t.done ? 'إجابات MCQ صح: ' + arNum(t.right) + ' من ' + arNum(t.done) + '.' : '';
    renderTop();
  }

  function copyText(text, hintEl) {
    if (!text) { hintEl.textContent = 'مفيش نص تنسخه'; return; }
    var done = function () { hintEl.textContent = 'اتنسخ ✓'; setTimeout(function () { hintEl.textContent = ''; }, 2500); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { hintEl.textContent = 'منع النسخ — حدد النص وانسخه'; });
    } else { hintEl.textContent = 'حدد النص وانسخه يدوي'; }
  }

  /* ---------- practice ---------- */
  var TOPICS = [['all', 'ALL'], ['HVAC', 'HVAC'], ['Plumbing', 'Plumbing'], ['Firefighting', 'Firefighting'], ['Revit', 'Revit'], ['Drafting', 'Drafting'], ['Mechanical Power', 'Mechanical Power']];

  function renderFilters() {
    var box = $('pFilters');
    box.innerHTML = '';
    TOPICS.forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chipf' + (practice.topic === t[0] ? ' on' : '');
      b.setAttribute('data-t', t[0]);
      b.textContent = t[1];
      b.addEventListener('click', function () { practice.topic = t[0]; practice.current = null; nextPractice(); });
      box.appendChild(b);
    });
  }

  function pool(list) {
    if (practice.topic === 'all') return list;
    return list.filter(function (x) { return x.topic === practice.topic; });
  }
  function buildPracticePool() {
    var out = [];
    var kinds = practice.kind === 'all' ? ['mcq', 'tf', 'essay'] : [practice.kind];
    kinds.forEach(function (k) {
      var src = k === 'mcq' ? bank.mcq : (k === 'tf' ? bank.tf : bank.essay);
      pool(src).forEach(function (it) { out.push({ kind: k, item: it }); });
    });
    return out;
  }
  function renderMenu() {
    var box = $('menuList');
    box.innerHTML = '';
    MENU.forEach(function (m) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'menuItem';
      var t = document.createElement('b'); t.textContent = m[1];
      var s2 = document.createElement('span'); s2.textContent = m[2];
      b.appendChild(t); b.appendChild(s2);
      b.addEventListener('click', function () {
        if (m[0] === 'today') { renderDaily(); window.scrollTo(0, 0); return; }
        practice.kind = m[0]; practice.topic = 'all'; practice.current = null;
        nextPractice();
      });
      box.appendChild(b);
    });
  }

  function nextPractice() {
    var list = buildPracticePool();
    if (!list.length) return;
    var one = list[Math.floor(Math.random() * list.length)];
    if (practice.current && list.length > 1) {
      var guard = 0;
      while (one.item.id === practice.current.id && guard++ < 12) one = list[Math.floor(Math.random() * list.length)];
    }
    practice.current = one.kind === 'mcq' ? present(one.item) : one.item;
    practice.currentKind = one.kind;
    practice.answered = false;
    renderPractice();
  }

  function renderPractice() {
    $('menu').hidden = true;
    $('practice').hidden = false;
    $('practiceBtn').hidden = true;
    $('slots').hidden = true;
    $('slotNote').hidden = true;
    $('mcqCard').hidden = true;
    $('tfCard').hidden = true;
    $('essayCard').hidden = true;
    $('doneCard').hidden = true;
    $('dateBar').textContent = 'تمرين حر';
    renderFilters();

    var it = practice.current;
    var kind = practice.currentKind || (it.o ? 'mcq' : (typeof it.a === 'boolean' ? 'tf' : 'essay'));
    var isMcq = (kind === 'mcq');
    var isTf = (kind === 'tf');
    var isEssay = (kind === 'essay');
    badge($('pTopic'), it.topic, 'topic');
    badge($('pDiff'), it.d, 'diff');
    $('pType').textContent = isMcq ? 'MCQ' : (isTf ? 'TRUE / FALSE' : 'ESSAY');
    $('pQ').textContent = it.q;
    $('pSrc').textContent = 'المصدر: ' + (it.src || '');
    $('pWrite').hidden = !isEssay;
    $('pWriteRow').hidden = !isEssay;
    $('pWrite').value = '';
    $('pSaved').textContent = '';
    var opts = $('pOpts');
    opts.innerHTML = '';
    $('pAns').hidden = true;
    $('pReveal').hidden = !isEssay;
    $('pReveal').disabled = true;
    $('pReveal').classList.add('off');
    $('pNext').hidden = true;
    if (isTf) {
      ['صح', 'غلط'].forEach(function (txt, i) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'opt';
        var k = document.createElement('span'); k.className = 'k'; k.textContent = i === 0 ? 'أ' : 'ب';
        var sp = document.createElement('span'); sp.textContent = txt;
        b.appendChild(k); b.appendChild(sp);
        b.addEventListener('click', function () { answerPracticeTF(i); });
        opts.appendChild(b);
      });
    }
    if (isMcq) {
      it.o.forEach(function (text, i) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'opt';
        var k = document.createElement('span'); k.className = 'k'; k.textContent = KEYS[i];
        var s = document.createElement('span'); s.textContent = text;
        b.appendChild(k); b.appendChild(s);
        b.addEventListener('click', function () { answerPractice(i); });
        opts.appendChild(b);
      });
    }
  }

  function answerPracticeTF(i) {
    var q = practice.current;
    if (practice.answered) return;
    practice.answered = true;
    var correct = q.a ? 0 : 1;
    var kids = $('pOpts').children;
    for (var k = 0; k < kids.length; k++) {
      kids[k].disabled = true;
      if (k === correct) kids[k].classList.add('correct');
      else if (k === i) kids[k].classList.add('wrong');
    }
    var box = $('pAns');
    box.hidden = false; box.innerHTML = '';
    var v = document.createElement('div');
    v.className = 'verdict ' + (i === correct ? 'ok' : 'no');
    v.textContent = (i === correct ? 'صح ✓' : 'الإجابة الصح: ' + (q.a ? 'صح' : 'غلط'));
    var h3 = document.createElement('h3'); h3.textContent = 'ليه؟';
    var pp = document.createElement('p'); pp.textContent = q.r;
    box.appendChild(v); box.appendChild(h3); box.appendChild(pp);
    $('pNext').hidden = false;
    if (navigator.vibrate) navigator.vibrate(i === correct ? 12 : [10, 55, 10]);
  }

  function answerPractice(i) {
    var q = practice.current;
    if (practice.answered) return;
    practice.answered = true;
    paint($('pOpts'), q, i);
    showReason($('pAns'), q, { mcqOk: i === q.a });
    $('pReveal').hidden = true;
    $('pNext').hidden = false;
    if (navigator.vibrate) navigator.vibrate(i === q.a ? 12 : [10, 55, 10]);
  }

  function boot(data) {
    bank = data;
    $('mcqNext').addEventListener('click', function () { $('essayCard').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    $('esWrite').addEventListener('input', function () {
      var key = String(seqOf(view));
      var r = recOf(key);
      r.written = $('esWrite').value;
      putRec(key, r);
      $('esSaved').textContent = r.written ? 'محفوظ على جهازك' : '';
      var ok = ($('esWrite').value || '').trim().length >= 10;
      $('esReveal').disabled = !ok;
      $('esReveal').classList.toggle('off', !ok);
    });
    $('esCopy').addEventListener('click', function () { copyText($('esWrite').value, $('esSaved')); });
    $('pCopy').addEventListener('click', function () { copyText($('pWrite').value, $('pSaved')); });
    $('pWrite').addEventListener('input', function () {
      $('pSaved').textContent = 'مش محفوظ في التمرين';
      var ok = ($('pWrite').value || '').trim().length >= 10;
      $('pReveal').disabled = !ok;
      $('pReveal').classList.toggle('off', !ok);
    });
    $('esReveal').addEventListener('click', function () {
      var e = pairFor(view).essay;
      var cov = coverage($('esWrite').value || '', e);
      renderEssayAnswer($('esAns'), e, String(seqOf(view)), true, cov);
      $('esReveal').hidden = true;
      $('esDone').hidden = false;
    });
    $('esDone').addEventListener('click', finishDaily);
    $('practiceBtn').addEventListener('click', function () { practice.kind = 'all'; practice.topic = 'all'; nextPractice(); });
    $('menuBtn').addEventListener('click', function () {
      if (!$('menu').hidden) { renderDaily(); window.scrollTo(0, 0); return; }
      $('menu').hidden = false;
      $('mcqCard').hidden = true; $('tfCard').hidden = true; $('essayCard').hidden = true; $('doneCard').hidden = true;
      $('practice').hidden = true; $('practiceBtn').hidden = true; $('slots').hidden = true; $('slotNote').hidden = true;
      renderMenu();
    });
    $('tfNext').addEventListener('click', function () { $('essayCard').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    $('pBack').addEventListener('click', function () { window.scrollTo(0, 0); renderDaily(); });
    $('pNext').addEventListener('click', nextPractice);
    $('pReveal').addEventListener('click', function () {
      var e = practice.current;
      var box = $('pAns');
      var cov = coverage($('pWrite').value || '', e);
      box.hidden = false;
      box.innerHTML = '';
      if (cov) {
        var pctEl = document.createElement('div');
        pctEl.className = 'pct';
        pctEl.textContent = 'قرب إجابتك من الإجابة النموذجية: ' + arNum(cov.pct) + '%';
        box.appendChild(pctEl);
        var note0 = document.createElement('p');
        note0.className = 'hint';
        note0.textContent = 'النسبة بتقيس تغطية النقاط الأساسية، مش حكم على الصياغة.';
        box.appendChild(note0);
      }
      var h = document.createElement('h3'); h.textContent = 'الإجابة النموذجية';
      var ul = document.createElement('ul');
      e.ans.forEach(function (line) { var li = document.createElement('li'); li.textContent = line; ul.appendChild(li); });
      box.appendChild(h); box.appendChild(ul);
      $('pReveal').hidden = true;
      $('pNext').hidden = false;
    });
    renderDaily();
  }

  function getJSON(u) {
    return fetch(u, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }
  Promise.all([getJSON('mcq.json'), getJSON('essay.json'), getJSON('tf.json')])
    .then(function (r) { boot({ mcq: r[0].items, essay: r[1].items, tf: r[2].items }); })
    .catch(function () { $('loadErr').hidden = false; });

  if ('serviceWorker' in navigator) {
    var hadController = !!navigator.serviceWorker.controller;
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').then(function (reg) {
        try { reg.update(); } catch (err) {}
        setInterval(function () { try { reg.update(); } catch (err) {} }, 30 * 60 * 1000);
      }).catch(function () {});
    });
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (hadController && !window.__mepSwReload) { window.__mepSwReload = true; location.reload(); }
    });
  }
})();
