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
  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || { slots: {} }; } catch (e) { return { slots: {} }; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

  var state = load();
  var now = cairoParts();
  var today = ymd(now);
  var slotNow = currentSlot(parseInt(now.hour, 10) % 24);
  var day = dayNumber(today);
  var bank = null;
  var view = slotNow;
  var practice = { topic: 'all', current: null, answered: false };

  function seqOf(s) { return day * SLOTS.length + s; }
  function pick(arr, seed, prime) { return arr[((seed * prime) % arr.length + arr.length) % arr.length]; }
  function pairFor(s) {
    var seq = seqOf(s);
    return { seq: seq, mcq: pick(bank.mcq, seq, 7919), essay: pick(bank.essay, seq, 6271) };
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
      if (r.mcqOk === true || r.mcqOk === false) done++;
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
    $('practice').hidden = true;
    $('practiceBtn').hidden = false;
    $('slots').hidden = false;
    $('slotNote').hidden = false;
    var p = pairFor(view);
    var rec = recOf(String(p.seq));
    $('mcqCard').hidden = false;
    $('essayCard').hidden = false;
    $('doneCard').hidden = true;
    $('slotNote').textContent = 'تذكرة الساعة ' + SLOTS[view].label + (view === slotNow ? ' — دلوقتي' : ' — فاتت');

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

  function renderEssayAnswer(box, e, key, record) {
    box.hidden = false;
    box.innerHTML = '';
    var h = document.createElement('h3'); h.textContent = 'الإجابة النموذجية — علّم على اللي كتبته';
    box.appendChild(h);
    var rec = recOf(key);
    e.ans.forEach(function (line, i) {
      var lab = document.createElement('label');
      lab.className = 'check';
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = !!(rec.ticks && rec.ticks[i]);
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

  function nextPractice() {
    var mcqs = pool(bank.mcq), essays = pool(bank.essay);
    var useEssay = Math.random() < 0.28 && essays.length > 0;
    var list = useEssay ? essays : mcqs;
    var item = list[Math.floor(Math.random() * list.length)];
    if (practice.current && list.length > 1) {
      var guard = 0;
      while (item.id === practice.current.id && guard++ < 12) item = list[Math.floor(Math.random() * list.length)];
    }
    practice.current = item;
    practice.answered = false;
    renderPractice();
  }

  function renderPractice() {
    $('practice').hidden = false;
    $('practiceBtn').hidden = true;
    $('slots').hidden = true;
    $('slotNote').hidden = true;
    $('mcqCard').hidden = true;
    $('essayCard').hidden = true;
    $('doneCard').hidden = true;
    $('dateBar').textContent = 'تمرين حر';
    renderFilters();

    var it = practice.current;
    var isMcq = !!it.o;
    badge($('pTopic'), it.topic, 'topic');
    badge($('pDiff'), it.d, 'diff');
    $('pType').textContent = isMcq ? 'سؤال اختيار' : 'سؤال مقالي';
    $('pQ').textContent = it.q;
    $('pSrc').textContent = 'المصدر: ' + (it.src || '');
    $('pWrite').hidden = isMcq;
    $('pWriteRow').hidden = isMcq;
    $('pWrite').value = '';
    $('pSaved').textContent = '';
    var opts = $('pOpts');
    opts.innerHTML = '';
    $('pAns').hidden = true;
    $('pReveal').hidden = isMcq;
    $('pNext').hidden = true;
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
    });
    $('esCopy').addEventListener('click', function () { copyText($('esWrite').value, $('esSaved')); });
    $('pCopy').addEventListener('click', function () { copyText($('pWrite').value, $('pSaved')); });
    $('pWrite').addEventListener('input', function () { $('pSaved').textContent = 'مش محفوظ في التمرين'; });
    $('esReveal').addEventListener('click', function () {
      renderEssayAnswer($('esAns'), pairFor(view).essay, String(seqOf(view)), true);
      $('esReveal').hidden = true;
      $('esDone').hidden = false;
    });
    $('esDone').addEventListener('click', finishDaily);
    $('practiceBtn').addEventListener('click', function () { nextPractice(); });
    $('pBack').addEventListener('click', function () { window.scrollTo(0, 0); renderDaily(); });
    $('pNext').addEventListener('click', nextPractice);
    $('pReveal').addEventListener('click', function () {
      var e = practice.current;
      var box = $('pAns');
      box.hidden = false;
      box.innerHTML = '';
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
  Promise.all([getJSON('mcq.json'), getJSON('essay.json')])
    .then(function (r) { boot({ mcq: r[0].items, essay: r[1].items }); })
    .catch(function () { $('loadErr').hidden = false; });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
})();
