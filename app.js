(function () {
  'use strict';
  var DAY = 86400000;
  var TZ = 'Africa/Cairo';
  var KEY = 'mep-daily-v4';
  var WIN_HOURS = 2;                 // one window every two hours
  var WINS_PER_DAY = 24 / WIN_HOURS; // 12
  var NOTIFY_HOURS = [0, 2, 4, 12, 14, 16, 18, 20, 22]; // quiet 05:00-12:00
  function winLabel(h) {
    var names = ['١٢ بالليل','٢ بالليل','٤ الصبح','٦ الصبح','٨ الصبح','١٠ الصبح',
                 '١٢ الظهر','٢ الظهر','٤ العصر','٦ المغرب','٨ بالليل','١٠ بالليل'];
    return names[((h % 24) + 24) % 24 / WIN_HOURS];
  }
  function winRange(w) {
    var h = w * WIN_HOURS;
    return winLabel(h) + ' – ' + winLabel(h + WIN_HOURS);
  }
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
    var tr = null;
    if (Array.isArray(q.tr) && q.tr.length === n) {
      tr = [];
      for (k = 0; k < n; k++) tr.push(q.tr[idx[k]]);
    }
    return { id: q.id, topic: q.topic, d: q.d, q: q.q, o: out, a: ai < 0 ? 0 : ai, r: q.r, src: q.src,
             x: q.x, xk: q.xk, why: q.why, tr: tr, ct: q.ct || 'n', code: q.code || null };
  }
  var $ = function (id) { return document.getElementById(id); };
  try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) {}
  // Mixed Arabic/Latin lines reorder under the bidi algorithm: "68°C" comes out
  // "C°68" and a lone Latin word jumps to the wrong end. Isolating every ASCII
  // run keeps numbers, units and English terms in the order they were written.
  // Mixed Arabic/Latin lines: the browser picks the base direction per element
  // (dir=auto), which keeps an English sentence readable and an Arabic one RTL.
  function tx(el, t) {
    if (!el) return;
    el.textContent = (t === null || t === undefined) ? '' : String(t);
    el.setAttribute('dir', 'auto');
  }
  var AR_RUN = /([\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]+)/;
  function esc(s) {
    return String(s).replace(/[&<>]/g, function (c) {
      return c === '&' ? '&amp;' : (c === '<' ? '&lt;' : '&gt;');
    });
  }
  // Arabic stays RTL; every Latin/number run (25.5 m, 68°C, 500 gpm) is its own
  // isolated LTR island so the order inside it cannot be flipped.
  function rich(el, t) {
    if (!el) return;
    var str = (t === null || t === undefined) ? '' : String(t);
    var parts = str.split(AR_RUN), out = '';
    for (var i = 0; i < parts.length; i++) {
      var seg = parts[i];
      if (!seg) continue;
      if (AR_RUN.test(seg)) out += esc(seg);
      else if (/[0-9A-Za-z]/.test(seg)) {
        // keep the spaces outside the island, or the words either side collide
        var m = seg.match(/^(\s*)([\s\S]*?)(\s*)$/);
        // A formula or anything carrying brackets goes in whole, brackets and all:
        // pulling them into an RTL line mirrors them. Plain words still get their
        // surrounding punctuation peeled off so the colon stays against المصدر.
        var core = m[2], lead = '', body = core, trail = '';
        var t0 = core.trim();
        // a hyphen inside a word (R-410A, wet-bulb) is not a formula; a free-standing
        // minus is, and so is anything with brackets or an operator
        var mathish = /[=+×÷*\/<>≤≥~%()\[\]−]/.test(t0) || /(^|\s)-(\s|$)/.test(t0);
        if (mathish) {
          var body0 = t0.replace(/^[\s.,;:،؛!?]+/, '').replace(/[\s.,;:،؛!?]+$/, '');
          var at = core.indexOf(body0);
          lead = core.slice(0, at);
          body = body0;
          trail = core.slice(at + body0.length);
        } else {
          var i0 = 0, i1 = core.length;
          while (i0 < i1 && !/[0-9A-Za-z]/.test(core.charAt(i0))) i0++;
          while (i1 > i0 && !/[0-9A-Za-z]/.test(core.charAt(i1 - 1))) i1--;
          lead = core.slice(0, i0); body = core.slice(i0, i1); trail = core.slice(i1);
        }
        // a term stays on one line; a long English run is allowed to wrap instead of overflowing
        var cls = body.length > 34 ? 'bi biw' : 'bi';
        out += m[1] + esc(lead) + (body ? '<span class="' + cls + '" dir="ltr">' + esc(body) + '</span>' : '') + esc(trail) + m[3];
      }
      else out += esc(seg);
    }
    el.innerHTML = out;
  }
  // a source line: "المصدر:" is one unbreakable RTL unit, the source flows left of it
  // The citation line is driven by the item's citation type, never inferred:
  // "note" items show the paper's file and page, "code" items show the code,
  // its edition and the clause. A code item that somehow lost its edition or
  // section shows a marker, never a page number borrowed from a paper.
  function citeText(src, ct, code) {
    if (ct !== 'c') return src || '';
    if (code && code.name && code.ed && code.sec) {
      return code.name + ' — ' + code.ed + ' — بند ' + code.sec;
    }
    return 'مرجع ناقص';
  }
  function richSrc(el, src, ct, code) {
    if (!el) return;
    el.innerHTML = '<span class="srcLabel">' + (ct === 'c' ? 'الكود:' : 'المصدر:') + '</span> ';
    var box = document.createElement('span');
    rich(box, citeText(src, ct, code));
    el.appendChild(box);
  }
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
  function currentWin(hour, minute) { return Math.floor(((hour * 60) + (minute || 0)) / (WIN_HOURS * 60)); }
  function arNum(n) { try { return new Intl.NumberFormat('ar-EG').format(n); } catch (e) { return String(n); } }
  function arabicDate(d) {
    try { return new Intl.DateTimeFormat('ar-EG', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(d || new Date()); }
    catch (e) { return ymd(cairoParts()); }
  }

  /* ---- theme + motion layer ---- */
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t === 'light' ? 'light' : 'dark');
    try { localStorage.setItem('mep-theme', t); } catch (e) {}
  }
  (function () {
    var saved = 'dark';
    try { saved = localStorage.getItem('mep-theme') || 'dark'; } catch (e) {}
    applyTheme(saved);
    var b = $('themeBtn');
    if (b) b.addEventListener('click', function () {
      var now = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      applyTheme(now);
    });
  })();

  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || { slots: {} }; } catch (e) { return { slots: {} }; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

  var state = load();
  if (typeof state.set !== 'number') state.set = 0;
  if (typeof state.facts !== 'number') state.facts = 0;
  if (!('factIds' in state)) state.factIds = null;   // the three facts pinned for this open
  if (!state.days) state.days = {};
  var now = cairoParts();
  var today = ymd(now);
  var winNow = state.set;   // the current set of three cards
  var day = dayNumber(today);
  var bank = null;
  var view = winNow;
  var practice = { topic: 'all', kind: 'all', current: null, currentKind: 'mcq', answered: false };
  // The card on screen and the answer it reveals are the same object, pinned at
  // render time: the pool can reload or the day roll over and they stay in step.
  var currentEssay = null, currentEssayKey = null;
  var MENU = [
    ['today', 'النهاردة', '3 CARDS'],
    ['mcq', 'أسئلة اختيار', 'MCQ'],
    ['tf', 'صح / غلط', 'TRUE / FALSE'],
    ['essay', 'أسئلة مقالية', 'ESSAY'],
    ['all', 'تمرين حر', 'MIXED'],
    ['topics', 'المواضيع', 'CHOOSE TOPIC']
  ];

  function seqOf(w) { return w; }   // the set number is the record key
  // Never trust a count from a data file: the array length is the only truth.
  // An index that lands on nothing walks forward to the next real item instead of
  // falling back to a constant, so a short file can never pin one question forever.
  function pick(arr, seed, prime) {
    if (!arr || !arr.length) return null;
    var n = Math.floor(((seed * prime) % arr.length + arr.length) % arr.length);
    for (var k = 0; k < arr.length; k++) {
      var q = arr[(n + k) % arr.length];
      if (q && q.id && q.q) return q;
    }
    return null;
  }
  // Full answer history, not a rolling window: a card is served again only when
  // its whole topic pool has already been seen.
  function seen() {
    if (!state.seen) state.seen = (state.recent || []).slice();
    return state.seen;
  }
  function markSeen(id) {
    if (!id) return;
    var s = seen();
    if (s.indexOf(id) === -1) s.push(id);
    if (s.length > 8000) s.splice(0, s.length - 8000);
    state.recent = s.slice(-60);
    save();
  }
  function unseenOf(arr) {
    var used = seen();
    return (arr || []).filter(function (x) { return x && used.indexOf(x.id) === -1; });
  }
  function pickUnseen(arr, seed, prime) {
    if (!arr || !arr.length) return null;
    var fresh = unseenOf(arr);
    return pick(fresh.length ? fresh : arr, seed, prime);
  }
  // Repetition guard: no two cards from the same page of the same file in a row,
  // and a different topic is preferred over the one just served.
  function srcKey(it) {
    if (!it || !it.src) return '';
    return String(it.src).replace(/\s+/g, ' ').trim();
  }
  function recentCards() { return (state.lastCards || []).slice(-3); }
  function noteCard(it) {
    if (!it) return;
    var s = (state.lastCards || []);
    s.push({ id: it.id, src: srcKey(it), topic: it.topic });
    state.lastCards = s.slice(-6);
    save();
  }
  function blockedSrc(it, extraSrc) {
    var k = srcKey(it);
    if (!k) return false;
    var last = recentCards();
    for (var i = 0; i < last.length; i++) if (last[i].src === k) return true;
    return (extraSrc || []).indexOf(k) !== -1;
  }
  function spreadPick(arr, seed, prime, extraSrc, extraTopic) {
    var fresh = unseenOf(arr);
    var base = fresh.length ? fresh : (arr || []).slice();
    if (!base.length) return null;
    var ok = base.filter(function (x) { return !blockedSrc(x, extraSrc); });
    if (ok.length) base = ok;
    var last = recentCards();
    var prevTopic = last.length ? last[last.length - 1].topic : null;
    var notTopic = base.filter(function (x) {
      return x.topic !== prevTopic && (extraTopic || []).indexOf(x.topic) === -1;
    });
    if (notTopic.length) base = notTopic;
    var n = (((seed * prime) % base.length) + base.length) % base.length;
    return base[n];
  }
  function pickFresh(arr, seed, prime) {
    var q = pick(arr, seed, prime), guard = 0;
    while (q && arr.length > 1 && seen().indexOf(q.id) !== -1 && guard++ < 8) {
      seed += 1; q = pick(arr, seed, prime);
    }
    return q;
  }
  // Daily MCQ: each of the four slots takes a different discipline, and the
  // discipline rotation shifts with the day so every topic keeps coming round.
  // Within the discipline the question is chosen by a hash of the sequence, so
  // consecutive slots and consecutive days never walk in step.
  // weights he asked for: MEP dominates, Firefighting and HVAC ahead of Plumbing,
  // the other three are occasional treats. A set of three never carries two treats.
  // the daily run is MEP only: HVAC ahead of Firefighting ahead of Plumbing.
  // Everything else (Mechanical Power, Revit, Drafting) is reached from the topic picker.
  var TOPIC_W = { HVAC: 40, Firefighting: 34 };
  var TOPIC_ORDER = ['HVAC', 'Firefighting'];
  var TOPIC_BAG = [];
  (function () {
    for (var i = 0; i < TOPIC_ORDER.length; i++) {
      var t = TOPIC_ORDER[i];
      for (var k = 0; k < (TOPIC_W[t] || 0); k++) TOPIC_BAG.push(t);
    }
  })();
  function topicFor(seq) {
    var x = (((seq * 0.6180339887498949) % 1) + 1) % 1;
    return TOPIC_BAG[Math.floor(x * TOPIC_BAG.length) % TOPIC_BAG.length];
  }
  function dailyMcq(seq, s) {
    if (!bank.mcq.length) return null;
    var t = topicFor(seq);
    var list = bank.mcq.filter(function (q) { return q.topic === t; });
    if (!list.length) list = bank.mcq;
    // unseen first: the set number walks the pool of cards he has not answered
    // yet, and only falls back to the seen ones when that pool runs out
    var fresh = unseenOf(list);
    var pool = fresh.length ? fresh : list;
    var n = ((seq % pool.length) + pool.length) % pool.length;
    return pool[n];
  }
  function byId(arr, id) {
    if (!id) return null;
    for (var i = 0; i < (arr || []).length; i++) if (arr[i] && arr[i].id === id) return arr[i];
    return null;
  }
  // The set for a seq is decided once and kept, so leaving a card for a sheet,
  // going into practice, coming back or reloading the page lands on the same set.
  function pairFor(s) {
    var seq = seqOf(s);
    state.picks = state.picks || {};
    var kept = state.picks[seq];
    if (kept && typeof kept === 'object') {
      var km = byId(bank.mcq, kept.mcq), kt = byId(bank.tf, kept.tf), ke = byId(bank.essay, kept.essay);
      if (km && kt && ke) return { seq: seq, mcq: present(km), tf: kt, essay: ke };
    }
    var mcq = null;
    if (kept && typeof kept === 'string') mcq = byId(bank.mcq, kept);
    if (!mcq) mcq = dailyMcq(seq, s);
    var usedSrc = mcq ? [srcKey(mcq)] : [];
    var usedTopic = mcq ? [mcq.topic] : [];
    var tf = spreadPick(bank.tf, seq, 5077, usedSrc, usedTopic);
    if (tf) { usedSrc.push(srcKey(tf)); usedTopic.push(tf.topic); }
    var essay = spreadPick(bank.essay, seq, 6271, usedSrc, usedTopic);
    state.picks[seq] = { mcq: mcq ? mcq.id : null, tf: tf ? tf.id : null, essay: essay ? essay.id : null };
    save();
    return { seq: seq, mcq: present(mcq), tf: tf, essay: essay };
  }
  var FACT_STRIDE = { HVAC: 7919, Firefighting: 5077 };
  var FACT_ORDER = ['HVAC', 'Firefighting'];
  function factsForCursor(cursor) {
    var out = [], all = (bank && bank.facts) || [];
    FACT_ORDER.forEach(function (t, i) {
      var list = all.filter(function (f) { return f.topic === t; });
      if (!list.length) return;
      var fresh = unseenOf(list);
      var pool = fresh.length ? fresh : list;
      var picked = null;
      for (var k = 0; k < pool.length; k++) {
        var cand = pool[(cursor * FACT_STRIDE[t] + i * 13 + k) % pool.length];
        if (cand && out.every(function (o) { return srcKey(o) !== srcKey(cand); })) { picked = cand; break; }
      }
      if (picked) out.push(picked);
    });
    // three facts on every open even when a topic is thin: fill from the whole pool
    var guard = 0;
    while (out.length < 3 && all.length && guard++ < 12) {
      var f = all[(cursor * 31 + out.length * 17 + guard) % all.length];
      if (out.indexOf(f) === -1) out.push(f);
    }
    return out;
  }
  var sheetOpen = false;
  var factsScreen = true;   // every open lands on the facts screen; تمام reveals the card
  function applyFactsScreen() {
    var fc = $('factsCard');
    var cards = [$('mcqCard'), $('tfCard'), $('essayCard'), $('doneCard')];
    if (factsScreen) {
      for (var i = 0; i < cards.length; i++) if (cards[i]) cards[i].hidden = true;
      if ($('practiceBtn')) $('practiceBtn').hidden = true;
      if ($('menu')) $('menu').hidden = true;
      if ($('practice')) $('practice').hidden = true;
      if (fc) fc.hidden = !((bank && bank.facts) || []).length;
      try { window.scrollTo(0, 0); } catch (e) {}
    } else {
      if (fc) fc.hidden = true;
      if ($('practiceBtn')) $('practiceBtn').hidden = false;
    }
  }
  function dismissFacts() {
    factsScreen = false;
    applyFactsScreen();
    showStep(typeof stepNow === 'number' ? stepNow : 0);
    try { window.scrollTo(0, 0); } catch (e) {}
  }
  function openFactSheet(f) {
    var sh = $('factSheet');
    if (!sh) return;
    $('sheetTitle').textContent = f.id.replace(/^F-/, '');
    var body = $('sheetBody');
    body.innerHTML = '';
    var q = document.createElement('p'); q.className = 'sheetFact'; rich(q, f.t); body.appendChild(q);
    var x = document.createElement('p'); x.className = 'sheetX'; rich(x, f.x); body.appendChild(x);
    $('factsCard').hidden = true;
    sh.hidden = false;
    body.scrollTop = 0;
    sheetOpen = true;
    try { state.scrollBack = window.scrollY || 0; save(); } catch (e) {}
    try { history.pushState({ mepSheet: 1 }, ''); } catch (e) {}
    try { window.scrollTo(0, 0); } catch (e) {}
  }
  function closeFactSheet(fromPop) {
    var sh = $('factSheet');
    if (!sh || sh.hidden) return;
    sh.hidden = true;
    sheetOpen = false;
    renderFacts();
    if (!fromPop) { try { if (history.state && history.state.mepSheet) history.back(); } catch (e) {} }
    try { if (typeof state.scrollBack === 'number') window.scrollTo(0, state.scrollBack); } catch (e) {}
  }
  function renderFacts() {
    var card = $('factsCard');
    if (!card) return;
    // The three facts belong to the OPEN, not to the render: closing an explanation,
    // a back step or any repaint must show the same three again. Only a genuine open
    // (see isRealOpen / the resume path) clears the pin, and that is what rotates them.
    var list = [];
    if (state.factIds && state.factIds.length) {
      var pool = (bank && bank.facts) || [];
      list = state.factIds.map(function (id) {
        for (var i = 0; i < pool.length; i++) if (pool[i] && pool[i].id === id) return pool[i];
        return null;
      }).filter(function (f) { return !!f; });
    }
    if (!list.length) {
      list = factsForCursor(state.facts);
      if (!list.length) { card.hidden = true; if (!((bank && bank.facts) || []).length) refetchFacts(1); return; }
      state.factIds = list.map(function (f) { return f.id; });
      state.facts = (state.facts || 0) + 1;   // the cursor moves once per pick, not once per render
    }
    list.forEach(function (f) { if (f && f.id) markSeen(f.id); });
    save();
    card.hidden = !factsScreen;
    var box = $('factsList');
    box.innerHTML = '';
    list.forEach(function (f) {
      var row = document.createElement('button'); row.type = 'button'; row.className = 'factRow';
      var b = document.createElement('span'); b.className = 'badge topic';
      b.textContent = f.topic; b.setAttribute('data-t', f.topic);
      var p = document.createElement('p'); p.className = 'factText'; rich(p, f.t);
      var s = document.createElement('p'); s.className = 'factSrc';
      if (f.src) richSrc(s, f.src, f.ct, f.code);
      row.appendChild(b); row.appendChild(p); row.appendChild(s);
      if (f.x) {
        var ex = document.createElement('span'); ex.className = 'explain'; ex.textContent = 'اشرحلي';
        row.appendChild(ex);
        row.addEventListener('click', function () { openFactSheet(f); });
      } else {
        row.disabled = true; row.style.cursor = 'default';
      }
      box.appendChild(row);
    });
  }
  function recOf(key) { return state.slots[key] || {}; }
  function putRec(key, rec) {
    state.slots[key] = rec;
    state.days[today] = true;
    // no backlog: only the set being worked on is kept
    for (var k in state.slots) if (k !== key) delete state.slots[k];
    save();
  }

  function streak() {
    var n = 0;
    var d = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10)));
    var key = function (dt) { return dt.toISOString().slice(0, 10); };
    if (!state.days[key(d)]) d = new Date(d.getTime() - 86400000);
    while (state.days[key(d)]) { n++; d = new Date(d.getTime() - 86400000); }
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
    if ($('hdate')) $('hdate').textContent = arabicDate();
    var t = totals();
    $('foot').textContent = t.done ? 'إجابات MCQ صح: ' + arNum(t.right) + ' من ' + arNum(t.done) : '';
    renderSlots();
  }

  function renderSlots() { /* the day is no longer divided into fixed slots */ }

  function badge(el, text, cls) {
    el.textContent = text;
    el.className = 'badge ' + cls;
    if (cls.indexOf('diff') === 0) el.setAttribute('data-d', text);
    else el.setAttribute('data-t', text);
  }

  /* ---- stepped daily flow: MCQ -> true/false -> essay, one card at a time ---- */
  var stepNow = 0;
  function stepsDone(p, rec) {
    return [rec.mcq === p.mcq.id, rec.tf === p.tf.id, rec.essay === p.essay.id];
  }
  function paintFlow(done) {
    var bar = $('flowBar');
    if (!bar) return;
    for (var i = 0; i < bar.children.length; i++) bar.children[i].className = done[i] ? 'on' : '';
    var ring = $('dayRing');
    if (ring) {
      var n = 0;
      for (var k = 0; k < done.length; k++) if (done[k]) n++;
      ring.style.setProperty('--p', String(Math.round((n / done.length) * 100)));
      ring.setAttribute('data-txt', n + ' / ' + done.length);
    }
  }
  (function () {
    var top = document.querySelector('.top');
    if (!top || document.getElementById('dayRing')) return;
    var r = document.createElement('div');
    r.id = 'dayRing'; r.className = 'dayRing'; r.setAttribute('data-txt', '0 / 3');
    top.appendChild(r);
  })();
  function showStep(n) {
    stepNow = n;
    state.step = n; save();
    var enterCls = 'enter';
    var cards = [$('mcqCard'), $('tfCard'), $('essayCard'), $('doneCard')];
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i];
      if (!c) continue;
      c.classList.remove('enter');
      if (i !== n) { c.hidden = true; continue; }
      c.hidden = false;
      c.classList.remove('enter');
      void c.offsetWidth;
      c.classList.add('enter');
      // the entrance is decoration only: drop it either way so nothing can stay hidden
      (function (el) {
        setTimeout(function () { el.classList.remove('enter'); }, 700);
      })(c);
    }
    var fc = $('factsCard');
    if (fc) fc.hidden = true;
    if (factsScreen) applyFactsScreen();
  }
  function goStep(n) {
    showStep(n);
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
  }

  function renderDaily() {
    $('menu').hidden = true;
    if ($('topics')) $('topics').hidden = true;
    $('practice').hidden = true;
    $('practiceBtn').hidden = factsScreen;
    if ($('slots')) $('slots').hidden = false;
    if ($('slotNote')) $('slotNote').hidden = false;
    view = winNow = state.set;
    var p = pairFor(view);
    var rec = recOf(String(p.seq));
    $('doneCard').hidden = true;
    renderFacts();
    if ($('slotNote')) $('slotNote').textContent = winRange(view);

    if (p.mcq) { markSeen(p.mcq.id); noteCard(p.mcq); }
    badge($('mcqTopic'), p.mcq.topic, 'topic');
    badge($('mcqDiff'), p.mcq.d, 'diff');
    rich($('mcqQ'), p.mcq.q);
    richSrc($('mcqSrc'), p.mcq.src || '', p.mcq.ct, p.mcq.code);
    var opts = $('mcqOpts');
    opts.innerHTML = '';
    p.mcq.o.forEach(function (text, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'opt';
      var k = document.createElement('span'); k.className = 'k'; k.textContent = KEYS[i];
      var s = document.createElement('span'); rich(s, text);
      b.appendChild(k); b.appendChild(s);
      b.addEventListener('click', function () { answerDaily(p, i); });
      opts.appendChild(b);
    });
    var answered = rec.mcq === p.mcq.id;
    $('mcqAns').hidden = true;
    $('mcqNext').hidden = !answered;
    if (answered) { paint($('mcqOpts'), p.mcq, rec.pick); showReason($('mcqAns'), p.mcq, rec); }

    badge($('tfTopic'), p.tf.topic, 'topic');
    badge($('tfDiff'), p.tf.d, 'diff');
    rich($('tfQ'), p.tf.q);
    richSrc($('tfSrc'), p.tf.src || '', p.tf.ct, p.tf.code);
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
      var pq = document.createElement('p'); rich(pq, p.tf.r);
      $('tfAns').appendChild(vv); $('tfAns').appendChild(hh); $('tfAns').appendChild(pq);
    }

    currentEssay = p.essay;
    currentEssayKey = String(p.seq);
    badge($('esTopic'), p.essay.topic, 'topic');
    badge($('esDiff'), p.essay.d, 'diff');
    rich($('esQ'), p.essay.q);
    richSrc($('esSrc'), p.essay.src || '', p.essay.ct, p.essay.code);
    var w = $('esWrite');
    w.value = rec.written || '';
    w.disabled = false;
    $('esSaved').textContent = rec.written ? 'محفوظ على جهازك' : '';
    $('esAns').hidden = true;
    var esDone = rec.essay === p.essay.id;
    $('esReveal').hidden = esDone;
    // the reveal is always available: he does not have to write first
    $('esReveal').disabled = false;
    $('esReveal').classList.remove('off');
    $('esDone').hidden = !esDone;
    if (esDone) { renderEssayAnswer($('esAns'), p.essay, String(p.seq), false); $('esDone').hidden = false; }
    renderTop();
    applyFactsScreen();
    var doneFlags = stepsDone(p, rec);
    paintFlow(doneFlags);
    var target = 0;
    if (doneFlags[0] && !doneFlags[1]) target = 1;
    else if (doneFlags[0] && doneFlags[1] && !doneFlags[2]) target = 2;
    else if (doneFlags[0] && doneFlags[1] && doneFlags[2]) target = 3;
    if (rec.done) target = 3;
    showStep(target);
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
    else if (rec.mcqOk === false) { v.className = 'verdict no'; v.textContent = 'مش صح'; }
    if (v.textContent) box.appendChild(v);
    if (q.why) {
      var hw = document.createElement('h3'); hw.textContent = 'ليه الإجابة دي صح';
      var pw = document.createElement('p'); rich(pw, q.why);
      box.appendChild(hw); box.appendChild(pw);
    }
    var h = document.createElement('h3'); rich(h, 'الإجابة الصح: ' + KEYS[q.a] + ' — ' + q.o[q.a]);
    var p1 = document.createElement('p'); rich(p1, q.r);
    box.appendChild(h); box.appendChild(p1);
    // provenance of the explanation: the paper's own words, or ours
    var prov = document.createElement('p');
    prov.className = 'prov';
    if (q.xk === 'own') {
      rich(prov, 'شرح من بره الورق — مش من الصفحة');
    } else if (q.ct === 'c') {
      rich(prov, 'الشرح من الكود' + (q.code && q.code.name ? ' — ' + q.code.name : ''));
    } else {
      rich(prov, 'الشرح من الورق' + (q.src ? ' — ' + String(q.src).split('—').pop().trim() : ''));
    }
    box.appendChild(prov);
    // the trap behind each wrong option, so a wrong pick teaches something
    if (Array.isArray(q.tr)) {
      var picked = rec && typeof rec.pick === 'number' ? rec.pick : -1;
      var wrong = [];
      for (var ti = 0; ti < q.o.length; ti++) {
        if (ti === q.a) continue;
        if (q.tr[ti]) wrong.push({ i: ti, t: q.tr[ti] });
      }
      if (picked >= 0 && picked !== q.a && q.tr[picked]) {
        var hT = document.createElement('h3'); hT.textContent = 'الفخ اللي وقعت فيه';
        var pT = document.createElement('p'); pT.className = 'trap hot'; rich(pT, q.tr[picked]);
        box.appendChild(hT); box.appendChild(pT);
      }
      var others = wrong.filter(function (w) { return w.i !== picked; });
      if (others.length) {
        var hO = document.createElement('h3'); hO.textContent = 'فخاخ الاختيارات التانية';
        box.appendChild(hO);
        others.forEach(function (w) {
          var li = document.createElement('p'); li.className = 'trap';
          var b = document.createElement('b'); b.textContent = KEYS[w.i] + ': ';
          li.appendChild(b); var sp = document.createElement('span'); rich(sp, w.t); li.appendChild(sp);
          box.appendChild(li);
        });
      }
    }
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
    // an authored why says why the statement is true or false; the r line is the
    // short reason the item shipped with. Both are shown when both exist.
    var pp = document.createElement('p'); rich(pp, p.tf.why || p.tf.r);
    box.appendChild(v); box.appendChild(h3); box.appendChild(pp);
    if (p.tf.why && p.tf.r) {
      var pr = document.createElement('p'); pr.className = 'prov'; rich(pr, p.tf.r);
      box.appendChild(pr);
    }
    if (p.tf.ct) {
      var pc = document.createElement('p'); pc.className = 'prov';
      rich(pc, p.tf.ct === 'c' && p.tf.code
        ? 'الشرح من الكود — ' + (p.tf.code.name || '')
        : 'الشرح من الورق' + (p.tf.src ? ' — ' + String(p.tf.src).split('—').pop().trim() : ''));
      box.appendChild(pc);
    }
    $('tfNext').hidden = false;
    renderTop();
    if (navigator.vibrate) navigator.vibrate(rec.tfOk ? 12 : [10, 55, 10]);
  }

  function renderEssayAnswer(box, e, key, record) {
    box.hidden = false;
    box.innerHTML = '';
    var h = document.createElement('h3'); h.textContent = 'الإجابة النموذجية — علّم على اللي كتبته';
    box.appendChild(h);
    var rec = recOf(key);
    e.ans.forEach(function (line, i) {
      var lab = document.createElement('label');
      lab.className = 'check bullet';
      // staggered settle: transform only, so a slow phone can never leave a line hidden
      lab.style.animationDelay = (i * 80) + 'ms';
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = !!(rec.ticks && rec.ticks[i]);
      cb.addEventListener('change', function () {
        var r = recOf(key);
        r.ticks = r.ticks || {};
        r.ticks[i] = cb.checked;
        putRec(key, r);
      });
      var sp = document.createElement('span'); rich(sp, line);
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

  function setComplete(rec) {
    if (!rec) return false;
    return rec.done === true || (!!rec.mcq && !!rec.tf && !!rec.essay);
  }
  // Called on every load and every return to the foreground. A finished set
  // gives way to the next one; an unfinished set stays put so nothing is skipped.
  // A genuine open of the app gives a new set once the current one is finished.
  // A back step inside the run is NOT an open: it must never advance or re-pick.
  function isRealOpen() {
    try {
      var n = performance.getEntriesByType('navigation')[0];
      if (!n) return true;
      return n.type === 'navigate' || n.type === 'reload';
    } catch (e) { return true; }
  }
  function advanceOnOpen() {
    if (!isRealOpen()) return;
    var rec = recOf(String(state.set));
    if (setComplete(rec)) {
      state.set = state.set + 1;
      save();
    }
  }

  function finishDaily() {
    var key = String(seqOf(view));
    var rec = recOf(key);
    rec.done = true; putRec(key, rec);
    showStep(3);
    if ($('doneMsg')) $('doneMsg').textContent = '';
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
  var TOPICS = [['all', 'ALL'], ['HVAC', 'HVAC'], ['Plumbing', 'Plumbing'], ['Firefighting', 'Firefighting'], ['Mechanical Power', 'Mechanical Power']];

  function renderFilters() {
    var box = $('pFilters');
    if (!box) return;
    box.innerHTML = '';
    box.hidden = true;               // the picker owns topic choice now
    if ($('pBack')) $('pBack').hidden = true;
    if ($('toTopics')) $('toTopics').hidden = false;
    return;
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
    // Keep practice from re-serving what was already shown today, unless that
    // would leave too little to practise (small topic filters).
    var used = seen();
    var fresh = out.filter(function (x) { return used.indexOf(x.item.id) === -1; });
    return fresh.length >= 8 ? fresh : out;
  }
  var PICKER = [
    ['HVAC', 'HVAC'], ['Firefighting', 'فاير']
  ];
  function topicCount(t) {
    return (bank.mcq || []).filter(function (q) { return q.topic === t; }).length +
           (bank.tf || []).filter(function (q) { return q.topic === t; }).length +
           (bank.essay || []).filter(function (q) { return q.topic === t; }).length;
  }
  var TOPIC_COLOR = {
    'HVAC': '#7fb2ff', 'Firefighting': '#ff6b6b', 'Plumbing': '#2fd4c4',
    'Mechanical Power': '#f2c14e', 'Revit': '#b18cff', 'Drafting': '#ff9d4d', 'all': '#c7d2e0'
  };
  function showTopics() {
    var box = $('topicList');
    if (!box) return;
    box.innerHTML = '';
    var total = (bank.mcq || []).length + (bank.tf || []).length + (bank.essay || []).length;
    var all = document.createElement('button');
    all.type = 'button'; all.className = 'topicChip';
    all.setAttribute('style', 'background:' + TOPIC_COLOR.all + ';color:#081428');
    all.textContent = 'الكل';
    var an = document.createElement('span'); an.className = 'cnt'; an.textContent = arNum(total);
    all.appendChild(an);
    all.addEventListener('click', function () {
      $('topics').hidden = true;
      practice.kind = 'all'; practice.topic = 'all'; practice.current = null; nextPractice();
    });
    box.appendChild(all);
    PICKER.forEach(function (p) {
      var n = topicCount(p[0]);
      if (!n) return;                      // an empty topic is hidden, never shown blank
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'topicChip';
      b.setAttribute('style', 'background:' + (TOPIC_COLOR[p[0]] || '#c7d2e0') + ';color:#081428');
      b.textContent = p[1];
      var s2 = document.createElement('span'); s2.className = 'cnt'; s2.textContent = arNum(n);
      b.appendChild(s2);
      b.addEventListener('click', function () {
        $('topics').hidden = true;
        practice.kind = 'all'; practice.topic = p[0]; practice.current = null;
        nextPractice();
      });
      box.appendChild(b);
    });
    var note = document.createElement('p');
    note.className = 'srcNote';
    note.textContent = 'السباكة والريفيت والرسم وميكانيكا باور: أسئلتهم هترجع لما تبعت ملفاتهم — كل سؤال هنا من ملفاتك بالصفحة.';
    box.appendChild(note);
    if ($('factsCard')) $('factsCard').hidden = true;
    ['mcqCard', 'tfCard', 'essayCard', 'doneCard'].forEach(function (id) { if ($(id)) $(id).hidden = true; });
    if ($('practice')) $('practice').hidden = true;
    if ($('practiceBtn')) $('practiceBtn').hidden = true;
    if ($('menu')) $('menu').hidden = true;
    $('topics').hidden = false;
    try { window.scrollTo(0, 0); } catch (e) {}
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
        if (m[0] === 'topics') { showTopics(); return; }
        practice.kind = m[0]; practice.topic = 'all'; practice.current = null;
        nextPractice();
      });
      box.appendChild(b);
    });
  }

  function nextPractice() {
    var list = buildPracticePool();
    if (!list.length) return;
    var prevTopic = practice.current ? practice.current.topic : null;
    var ok = list.filter(function (x) { return !blockedSrc(x.item) && x.item.topic !== prevTopic; });
    if (!ok.length) ok = list.filter(function (x) { return !blockedSrc(x.item); });
    if (!ok.length) ok = list;
    var one = ok[Math.floor(Math.random() * ok.length)];
    markSeen(one.item.id);
    noteCard(one.item);
    practice.current = one.kind === 'mcq' ? present(one.item) : one.item;
    practice.currentKind = one.kind;
    practice.answered = false;
    renderPractice();
  }

  function renderPractice() {
    $('menu').hidden = true;
    if ($('topics')) $('topics').hidden = true;
    if ($('factsCard')) $('factsCard').hidden = true;
    $('practice').hidden = false;
    $('practiceBtn').hidden = true;
    if ($('slots')) $('slots').hidden = true;
    if ($('slotNote')) $('slotNote').hidden = true;
    $('mcqCard').hidden = true;
    $('tfCard').hidden = true;
    $('essayCard').hidden = true;
    $('doneCard').hidden = true;
    if ($('hdate')) $('hdate').textContent = 'تمرين حر';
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
    richSrc($('pSrc'), it.src || '', it.ct, it.code);
    $('pWrite').hidden = !isEssay;
    $('pWriteRow').hidden = !isEssay;
    $('pWrite').value = '';
    $('pSaved').textContent = '';
    var opts = $('pOpts');
    opts.innerHTML = '';
    $('pAns').hidden = true;
    $('pReveal').hidden = !isEssay;
    $('pReveal').disabled = false;
    $('pReveal').classList.remove('off');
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
        var s = document.createElement('span'); rich(s, text);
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
    var pp = document.createElement('p'); rich(pp, q.r);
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


  /* ---- slot reminders -------------------------------------------------------
     The browser can only notify while this app is installed and the phone lets it;
     a closed app with the screen locked needs a push server or the Android shell.
     Sound is the phone's own: the notification goes out on the default channel
     (no silent flag, no custom sound). */
  var NOTIFY_TIMER = null;
  function notifySupported() {
    return ('Notification' in window) && ('serviceWorker' in navigator);
  }
  function notifyState() {
    if (!notifySupported()) return 'unsupported';
    return Notification.permission;
  }
  function paintNotifyBtn() {
    var b = $('notifyBtn');
    if (!b) return;
    var st = notifyState();
    if (st === 'unsupported') { b.hidden = true; return; }
    b.hidden = false;
    b.textContent = st === 'granted' ? 'التنبيه شغال ✓' : (st === 'denied' ? 'التنبيه مقفول' : 'فعّل التنبيه');
    b.setAttribute('data-st', st);
  }
  function nextSlotAt(now) {
    var parts = cairoParts(now), h = parseInt(parts.hour, 10), m = parseInt(parts.minute, 10);
    var mins = h * 60 + m;
    for (var i = 0; i < NOTIFY_HOURS.length; i++) {
      var at = NOTIFY_HOURS[i] * 60;
      if (at > mins + 1) return { slot: at / 120, mins: at - mins };
    }
    return { slot: 0, mins: 24 * 60 - mins };
  }
  function fireReminder(slot) {
    if (notifyState() !== 'granted') return;

    navigator.serviceWorker.ready.then(function (reg) {
      reg.showNotification('MEP Daily — ' + winRange(slot), {
        body: 'سؤال اختيار، سؤال صح/غلط، وسؤال مقالي مستنيينك',
        tag: 'mep-slot-' + slot,
        icon: 'icon-192-v2.png',
        badge: 'favicon-32.png',
        silent: false,
        vibrate: [80, 40, 80],
        data: { slot: String(slot) }
      });
    }).catch(function () {});
  }
  function scheduleReminder() {
    if (notifyState() !== 'granted') return;
    if (NOTIFY_TIMER) clearTimeout(NOTIFY_TIMER);
    var nx = nextSlotAt(new Date());
    var ms = nx.mins * 60000;
    if (ms > 6 * 3600000) { NOTIFY_TIMER = setTimeout(scheduleReminder, 6 * 3600000); return; }
    NOTIFY_TIMER = setTimeout(function () { fireReminder(nx.slot); scheduleReminder(); }, ms);
  }
  function askNotify() {
    if (!notifySupported()) return;
    if (Notification.permission === 'granted') { scheduleReminder(); paintNotifyBtn(); return; }
    Notification.requestPermission().then(function () { paintNotifyBtn(); scheduleReminder(); }).catch(function () {});
  }
  function boot(data) {
    bank = data;
    // factsClose is bound to dismissFacts below
    $('mcqNext').addEventListener('click', function () { goStep(1); });
    $('esWrite').addEventListener('input', function () {
      var key = String(seqOf(view));
      var r = recOf(key);
      r.written = $('esWrite').value;
      putRec(key, r);
      $('esSaved').textContent = r.written ? 'محفوظ على جهازك' : '';
      $('esReveal').disabled = false;
      $('esReveal').classList.remove('off');
    });
    $('esCopy').addEventListener('click', function () { copyText($('esWrite').value, $('esSaved')); });
    $('pCopy').addEventListener('click', function () { copyText($('pWrite').value, $('pSaved')); });
    $('pWrite').addEventListener('input', function () {
      $('pSaved').textContent = 'مش محفوظ في التمرين';
      $('pReveal').disabled = false;
      $('pReveal').classList.remove('off');
    });
    $('esReveal').addEventListener('click', function () {
      var e = currentEssay;
      if (!e) { e = pairFor(view).essay; currentEssay = e; currentEssayKey = String(seqOf(view)); }
      renderEssayAnswer($('esAns'), e, currentEssayKey || String(seqOf(view)), true);
      $('esReveal').hidden = true;
      $('esDone').hidden = false;
    });
    $('esDone').addEventListener('click', finishDaily);
    if ($('topicsBack')) $('topicsBack').addEventListener('click', function () { renderDaily(); window.scrollTo(0, 0); });
    if ($('toTopics')) $('toTopics').addEventListener('click', function () { showTopics(); });
    $('factsClose').addEventListener('click', dismissFacts);
    if ($('againBtn')) $('againBtn').addEventListener('click', function () {
      state.set = state.set + 1; save();
      factsScreen = false;
      renderDaily();
      goStep(0);
    });
    if ($('closeBtn')) $('closeBtn').addEventListener('click', function () {
      // the Android wrapper exposes MepApp.finish(); a plain tab falls back to window.close()
      if (window.MepApp && typeof window.MepApp.finish === 'function') { window.MepApp.finish(); return; }
      if (window.close) { window.close(); return; }
    });
    $('practiceBtn').addEventListener('click', function () { practice.kind = 'all'; practice.topic = 'all'; nextPractice(); });
    $('menuBtn').addEventListener('click', function () {
      if (!$('menu').hidden) { renderDaily(); window.scrollTo(0, 0); return; }
      $('menu').hidden = false;
      if ($('factsCard')) $('factsCard').hidden = true;
      $('mcqCard').hidden = true; $('tfCard').hidden = true; $('essayCard').hidden = true; $('doneCard').hidden = true;
      $('practice').hidden = true; $('practiceBtn').hidden = true; if ($('slots')) $('slots').hidden = true; if ($('slotNote')) $('slotNote').hidden = true;
      renderMenu();
    });
    $('tfNext').addEventListener('click', function () { goStep(2); });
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
    window.addEventListener('pageshow', function (e) {
      // restored from the back/forward cache: the same open, so the same three facts
      if (e.persisted) { factsScreen = true; renderDaily(); window.scrollTo(0, 0); }
    });
    window.__mepRich = rich;
    factsScreen = true;
    $('sheetBack').addEventListener('click', function () { closeFactSheet(false); });
    // One buffer entry at boot, so a back press inside the app closes the panel it
    // came from instead of leaving the app (leaving it means a fresh open, and a
    // fresh open is allowed to move to a new set).
    try { history.pushState({ mepRoot: 1 }, ''); } catch (e) {}
    window.addEventListener('popstate', function () {
      if (sheetOpen) { closeFactSheet(true); return; }
      // Back inside the run: repaint the card that was on screen. The set and the
      // picks are pinned, so this lands on the same questions with their answers.
      try { renderDaily(); } catch (e) {}
    });
    advanceOnOpen();
    if (isRealOpen()) { state.factIds = null; }   // a genuine open gets new facts
    state.facts = state.facts + 1; save();
    if (!((bank.facts || []).length)) refetchFacts(10);
    var nb = $('notifyBtn');
    if (nb) nb.addEventListener('click', askNotify);
    paintNotifyBtn();
    scheduleReminder();
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      factsScreen = true;
      advanceOnOpen();
      state.factIds = null;   // coming back to the app is an open: new facts
      state.facts = state.facts + 1; save();
      renderDaily();
      paintNotifyBtn();
      scheduleReminder();
    });
    renderDaily();
  }

  function getJSON(u, tries) {
    return fetch(u, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .catch(function (e) {
        if (tries && tries > 0) {
          return new Promise(function (res) { setTimeout(res, 450); }).then(function () { return getJSON(u, tries - 1); });
        }
        throw e;
      });
  }
  // facts are the first thing he sees: if the fetch loses a cold start, keep trying
  function refetchFacts(n) {
    if (n <= 0) return;
    setTimeout(function () {
      getJSON('facts.json', 1).then(function (d) {
        var items = (d && d.items) || [];
        if (items.length) { bank.facts = items; renderFacts(); }
        else refetchFacts(n - 1);
      }).catch(function () { refetchFacts(n - 1); });
    }, 1200);
  }
  // the bank is split into one file per source so a publish never has to rewrite one big file
  function loadBank() {
    return getJSON('bank-parts.json').then(function (m) {
      var parts = (m && m.parts) || [];
      if (!parts.length) throw new Error('no parts');
      return Promise.all(parts.map(function (p) { return getJSON(p); }))
        .then(function (list) {
          var all = [];
          list.forEach(function (d) { (d && d.items || []).forEach(function (q) { all.push(q); }); });
          return { items: all };
        });
    }).catch(function () { return getJSON('bank.json'); });
  }
  Promise.all([
    loadBank(),
    getJSON('mcq-r.json').catch(function () { return { r: {} }; }),
    getJSON('essay.json').catch(function () { return { items: [] }; }),
    getJSON('tf.json').catch(function () { return { items: [] }; }),
    getJSON('facts.json', 4).catch(function () { return { items: [] }; })
  ])
    .then(function (r) {
      var ex = (r[1] && r[1].r) || {};
      var qs = (r[0] && r[0].items) || [];
      qs.forEach(function (q) { if (q && !q.r && ex[q.id]) q.r = ex[q.id]; });
      boot({
        mcq: qs,
        essay: (r[2] && r[2].items) || [],
        tf: (r[3] && r[3].items) || [],
        facts: (r[4] && r[4].items) || []
      });
    })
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
