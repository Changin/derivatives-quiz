/* 파생상품투자권유자문인력 랜덤 퀴즈 — 문제는 승인된 계정으로 로그인했을 때만 Firestore에서 불러옴 (cloud.js) */
(function () {
  'use strict';

  var EXAM_DATE = new Date(2026, 11, 20); // 2026-12-20
  var NUMS = ['①', '②', '③', '④'];

  var SUBJECTS = {
    1: { name: '1과목', title: '파생상품Ⅰ', areas: '선물 13 · 옵션 12' },
    2: { name: '2과목', title: '파생상품Ⅱ', areas: '스왑 8 · 기타파생상품·파생결합증권 17' },
    3: { name: '3과목', title: '리스크관리 및 직무윤리', areas: '리스크관리 8 · 영업실무 5 · 직무윤리·투자자분쟁예방 12' },
    4: { name: '4과목', title: '파생상품법규', areas: '자본시장법규(금소법 포함) 17 · 협회규정 4 · 거래소규정 4' }
  };
  var MODES = [
    { id: 'all', label: '전체 랜덤', desc: '선택 범위 전체' },
    { id: 'unseen', label: '안 푼 문제', desc: '처음 보는 문제만' },
    { id: 'wrong', label: '틀린 문제', desc: '마지막에 틀린 문제' },
    { id: 'starred', label: '별표 문제', desc: '★ 표시한 문제' }
  ];
  // 문제 출처: source 필드(예제·확인문제)가 있으면 교안 문제, 없으면 자체 제작 문제
  var ORIGINS = [
    { id: 'textbook', label: '교안 문제', desc: '교안 예제·확인문제' },
    { id: 'custom', label: '자체 제작', desc: '직접 만든 문제' },
    { id: 'all', label: '둘 다', desc: '교안 + 자체 제작' }
  ];
  function originOf(q) { return q.source ? 'textbook' : 'custom'; }
  function originOk(q, origin) { return origin === 'all' || originOf(q) === origin; }

  /* ---------- 단원·섹션 (js/taxonomy.js) ---------- */
  // 문항의 sec 이 구조에 없으면(분류 전 데이터 등) 과목별 '미분류' 섹션으로 모은다
  var SEC = {};          // 섹션 id → { id, name, subject, unit }
  var UNITS = {};        // 과목 → [{ id, name, sections: [{ id, name }] }]
  (window.TAXONOMY || []).forEach(function (s) {
    UNITS[s.subject] = (s.units || []).map(function (u) {
      var secs = (u.sections || []).map(function (x) {
        SEC[x.id] = { id: x.id, name: x.name, subject: s.subject, unit: u.id };
        return { id: x.id, name: x.name };
      });
      return { id: u.id, name: u.name, sections: secs };
    });
  });
  function noSecId(subject) { return 'x-' + subject; }
  function secOf(q) {
    var s = SEC[q.sec];
    return s && s.subject === q.subject ? q.sec : noSecId(q.subject);
  }
  function sectionOk(q) { return !store.off[secOf(q)]; }

  /* ---------- 데이터 ---------- */
  // 문제는 승인된 계정으로 로그인한 뒤 cloud.js가 Firestore에서 받아 setBank()로 넣어 준다 (게스트는 빈 상태)
  var BANK = [];
  var BY_ID = {};
  function setBank(list) {
    BANK = (list || []).filter(function (q) {
      return q && q.id && SUBJECTS[q.subject] && Array.isArray(q.choices) && q.choices.length === 4 &&
        q.answer >= 1 && q.answer <= 4 && q.question;
    });
    BY_ID = {};
    BANK.forEach(function (q) { BY_ID[q.id] = q; });
  }

  // 접근 상태: init(확인 중) | unavailable | guest | loading | pending(승인 대기) | error | ready
  var gate = window.Cloud ? 'init' : 'unavailable';
  var gateInfo = {};

  /* ---------- 저장소 (실패해도 동작) ---------- */
  // 로그인하지 않으면 메모리에서만 유지(저장 X), 로그인하면 계정별로 Firestore에 저장(cloud.js)
  try { localStorage.removeItem('dqz.v1'); } catch (e) { /* 이전 버전이 브라우저에 남긴 기록 정리 */ }
  var store = normalize(null);
  function normalize(s) {
    s = s && typeof s === 'object' ? s : {};
    s.sel = Array.isArray(s.sel) && s.sel.length ? s.sel : [1, 2, 3, 4];
    s.mode = s.mode || 'all';
    s.origin = s.origin === 'textbook' || s.origin === 'custom' ? s.origin : 'all';
    // 제외한 섹션 { 섹션 id: 1 }. 기본은 전부 포함이라 예전 기록에는 없음
    var off = {};
    if (s.off && typeof s.off === 'object' && !Array.isArray(s.off)) {
      Object.keys(s.off).forEach(function (k) { if (s.off[k]) off[k] = 1; });
    }
    s.off = off;
    s.hist = s.hist || {};
    s.star = s.star || {};
    s.deck = s.deck || null;
    return s;
  }
  function save() {
    if (window.Cloud) window.Cloud.save(store);
  }

  /* ---------- DOM ---------- */
  function $(id) { return document.getElementById(id); }
  var el = {
    home: $('viewHome'), quiz: $('viewQuiz'), done: $('viewDone'),
    btnHome: $('btnHome'), dday: $('dday'), sessionStat: $('sessionStat'),
    progressWrap: $('progressWrap'), progressBar: $('progressBar'),
    subjectList: $('subjectList'), modeList: $('modeList'), btnSelectAll: $('btnSelectAll'), btnReset: $('btnReset'),
    subjectBlock: $('subjectBlock'), modeBlock: $('modeBlock'), originBlock: $('originBlock'), originList: $('originList'),
    qSubject: $('qSubject'), qArea: $('qArea'), qLevel: $('qLevel'), qNo: $('qNo'), qText: $('qText'), qBox: $('qBox'),
    choices: $('choices'), result: $('result'), resultHead: $('resultHead'), explain: $('explain'), ref: $('ref'),
    doneTitle: $('doneTitle'), doneScore: $('doneScore'), doneSubjects: $('doneSubjects'),
    btnStar: $('btnStar'), btnPrimary: $('btnPrimary'), btnSecondary: $('btnSecondary'), toast: $('toast')
  };

  var view = 'home';
  var cur = null;       // 현재 문제
  var picked = 0;       // 선택한 보기(1~4)
  var checked = false;  // 정답 확인 여부

  /* ---------- 유틸 ---------- */
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function pct(c, n) { return n ? Math.round(c / n * 100) : 0; }
  function make(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  var toastTimer = null;
  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.hidden = true; }, 2200);
  }
  // 선택 과목 안에서 제외한 섹션 목록 (덱 키·저장용)
  function offIn(sel) {
    return Object.keys(store.off).filter(function (k) {
      var subj = SEC[k] ? SEC[k].subject : +k.slice(2);
      return sel.indexOf(subj) >= 0;
    }).sort();
  }
  // 출처가 '둘 다'이고 제외한 섹션이 없으면 예전 형식(과목|방식)을 그대로 써서, 기존에 풀던 덱도 이어 풀 수 있게 한다
  function selKey() {
    var off = offIn(store.sel);
    return store.sel.slice().sort().join(',') + '|' + store.mode + (store.origin !== 'all' ? '|' + store.origin : '') +
      (off.length ? '|x:' + off.join(',') : '');
  }

  function pool(mode, sel, origin) {
    origin = origin || store.origin;
    return BANK.filter(function (q) {
      if (sel.indexOf(q.subject) < 0) return false;
      if (!originOk(q, origin)) return false;
      if (!sectionOk(q)) return false;
      var h = store.hist[q.id];
      if (mode === 'unseen') return !h;
      if (mode === 'wrong') return h && h.last === 0;
      if (mode === 'starred') return !!store.star[q.id];
      return true;
    });
  }

  /* ---------- D-day ---------- */
  function renderDday() {
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var d = Math.round((EXAM_DATE - today) / 86400000);
    if (d > 0) el.dday.textContent = 'D-' + d;
    else if (d === 0) el.dday.textContent = 'D-DAY';
    else el.dday.hidden = true;
  }

  /* ---------- 시작 화면 ---------- */
  function renderHome() {
    view = 'home';
    show(el.home);
    el.btnHome.hidden = true;
    el.sessionStat.hidden = true;
    el.progressWrap.hidden = true;
    el.btnStar.hidden = true;

    // 승인된 계정으로 문제를 받기 전에는 출제범위·풀이 방식을 숨기고, 하단 버튼을 로그인/다시 확인 용도로 쓴다
    var open = gate === 'ready';
    el.subjectBlock.hidden = !open;
    el.originBlock.hidden = !open;
    el.modeBlock.hidden = !open;
    el.btnReset.hidden = !open;
    if (!open) {
      el.subjectList.textContent = '';
      el.originList.textContent = '';
      el.modeList.textContent = '';
      el.btnSecondary.hidden = true;
      var label = {
        init: '로그인 상태 확인 중…', loading: '문제 불러오는 중…', guest: 'Google로 로그인',
        pending: '승인 여부 다시 확인', error: '다시 시도', unavailable: '로그인을 사용할 수 없어요'
      };
      el.btnPrimary.textContent = label[gate] || '';
      el.btnPrimary.disabled = !(gate === 'guest' || gate === 'pending' || gate === 'error');
      return;
    }

    // 과목 (+ 단원·섹션 선택)
    var stats = sectionStats();
    el.subjectList.textContent = '';
    [1, 2, 3, 4].forEach(function (s) {
      var qs = BANK.filter(function (q) { return q.subject === s && originOk(q, store.origin); });
      var seen = 0, n = 0, c = 0;
      qs.forEach(function (q) {
        var h = store.hist[q.id];
        if (h) { seen++; n += h.n; c += h.c; }
      });
      var units = subjectUnits(s);
      var allIds = sectionIds(units);
      var inSel = store.sel.indexOf(s) >= 0;
      var state = inSel ? checkState(allIds) : 'false';
      var item = make('div', 'subject-item');
      var b = make('button', 'subject');
      b.type = 'button';
      b.dataset.focus = 'subj-' + s;
      b.setAttribute('role', 'checkbox');
      b.setAttribute('aria-checked', state);
      var chk = make('span', 'check');
      chk.innerHTML = CHECK_SVG;
      var name = make('span', 'subject-name', SUBJECTS[s].name + ' ');
      name.appendChild(make('small', null, SUBJECTS[s].title));
      var areas = make('span', 'subject-areas', SUBJECTS[s].areas);
      var stat = make('span', 'subject-stat');
      var meter = make('span', 'meter');
      var fill = make('i');
      fill.style.width = (qs.length ? seen / qs.length * 100 : 0) + '%';
      meter.appendChild(fill);
      stat.appendChild(make('span', null, '푼 문제 ' + seen + '/' + qs.length));
      stat.appendChild(meter);
      stat.appendChild(make('span', null, n ? '정답률 ' + pct(c, n) + '%' : '정답률 -'));
      b.appendChild(chk); b.appendChild(name); b.appendChild(areas); b.appendChild(stat);
      // 전부 선택 상태면 해제, 일부만 또는 해제 상태면 과목 전체 선택
      b.addEventListener('click', function () {
        setSubject(s, state !== 'true');
        clearOff(allIds);
        save();
        focusKey = 'subj-' + s;
        renderHome();
      });
      item.appendChild(b);

      // 섹션 정보가 있는 과목만 단원·섹션 선택을 보여 준다 (분류 전 데이터면 숨김)
      if (units.some(function (u) { return u.id !== noSecId(s); })) {
        var onCnt = inSel ? allIds.filter(function (k) { return !store.off[k]; }).length : 0;
        var tg = make('button', 'sec-toggle');
        tg.type = 'button';
        tg.dataset.focus = 'tg-' + s;
        tg.setAttribute('aria-expanded', expanded[s] ? 'true' : 'false');
        tg.setAttribute('aria-controls', 'secPanel' + s);
        tg.appendChild(make('span', null, '단원·섹션 선택'));
        tg.appendChild(make('span', 'sec-sum', !inSel ? '선택 안 함'
          : onCnt === allIds.length ? '전체 ' + allIds.length + '개' : allIds.length + '개 중 ' + onCnt + '개'));
        var caret = make('span', 'caret');
        caret.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
        tg.appendChild(caret);
        tg.addEventListener('click', function () {
          expanded[s] = !expanded[s];
          focusKey = 'tg-' + s;
          renderHome();
        });
        item.appendChild(tg);
        if (expanded[s]) item.appendChild(renderSecPanel(s, units, allIds, inSel, stats));
      }
      el.subjectList.appendChild(item);
    });
    var allOn = store.sel.length === 4 && !Object.keys(store.off).length;
    el.btnSelectAll.textContent = allOn ? '전체 해제' : '전체 선택';
    if (focusKey) {
      var f = el.subjectList.querySelector('[data-focus="' + focusKey + '"]');
      if (f) f.focus();
      focusKey = null;
    }

    // 문제 출처 (선택한 과목 기준 문항 수)
    el.originList.textContent = '';
    ORIGINS.forEach(function (o) {
      var cnt = pool('all', store.sel, o.id).length;
      var b = make('button', 'mode');
      b.type = 'button';
      b.dataset.origin = o.id;
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', store.origin === o.id ? 'true' : 'false');
      b.appendChild(make('b', null, o.label));
      b.appendChild(make('span', null, cnt + '문항 · ' + o.desc));
      b.addEventListener('click', function () { store.origin = o.id; save(); renderHome(); });
      el.originList.appendChild(b);
    });

    // 풀이 방식
    el.modeList.textContent = '';
    MODES.forEach(function (m) {
      var cnt = pool(m.id, store.sel).length;
      var b = make('button', 'mode');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', store.mode === m.id ? 'true' : 'false');
      b.appendChild(make('b', null, m.label));
      b.appendChild(make('span', null, cnt + '문항 · ' + m.desc));
      b.addEventListener('click', function () { store.mode = m.id; save(); renderHome(); });
      el.modeList.appendChild(b);
    });

    // 하단 버튼
    var total = pool(store.mode, store.sel).length;
    var d = store.deck;
    var resumable = d && d.key === selKey() && d.pos < d.ids.length && d.pos > 0;
    el.btnSecondary.hidden = !resumable;
    el.btnSecondary.textContent = '새로 섞기';
    el.btnPrimary.disabled = !store.sel.length || (!resumable && !total);
    if (!store.sel.length) el.btnPrimary.textContent = '과목을 선택하세요';
    else if (resumable) el.btnPrimary.textContent = '이어서 풀기 (' + d.pos + '/' + d.ids.length + ')';
    else if (!total) el.btnPrimary.textContent = '해당하는 문제가 없어요';
    else el.btnPrimary.textContent = total + '문항 랜덤 풀기';
  }

  /* ---------- 단원·섹션 선택 ---------- */
  var CHECK_SVG = '<svg class="tick" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
    '<svg class="dash" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 12h12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';
  var expanded = {};    // 과목별 섹션 목록 펼침 여부 (저장하지 않음)
  var focusKey = null;  // 다시 그린 뒤 포커스를 돌려줄 버튼

  // 현재 출처 기준 섹션별 문항 수·푼 문항 수
  function sectionStats() {
    var st = {};
    BANK.forEach(function (q) {
      if (!originOk(q, store.origin)) return;
      var k = secOf(q), x = st[k] || (st[k] = { n: 0, seen: 0 });
      x.n++;
      if (store.hist[q.id]) x.seen++;
    });
    return st;
  }
  // 과목에 실제 문항이 있는 단원·섹션만 (분류되지 않은 문항이 있으면 맨 끝에 '미분류')
  function subjectUnits(s) {
    var has = {};
    BANK.forEach(function (q) { if (q.subject === s) has[secOf(q)] = 1; });
    var list = (UNITS[s] || []).map(function (u) {
      return { id: u.id, name: u.name, sections: u.sections.filter(function (x) { return has[x.id]; }) };
    }).filter(function (u) { return u.sections.length; });
    if (has[noSecId(s)]) list.push({ id: noSecId(s), name: '미분류', sections: [{ id: noSecId(s), name: '미분류' }] });
    return list;
  }
  function sectionIds(units) {
    var a = [];
    units.forEach(function (u) { u.sections.forEach(function (x) { a.push(x.id); }); });
    return a;
  }
  function clearOff(ids) { ids.forEach(function (k) { delete store.off[k]; }); }
  function setSubject(s, on) {
    var i = store.sel.indexOf(s);
    if (on && i < 0) { store.sel.push(s); store.sel.sort(); }
    if (!on && i >= 0) store.sel.splice(i, 1);
  }
  function checkState(ids) {
    var on = ids.filter(function (k) { return !store.off[k]; }).length;
    return on === ids.length ? 'true' : on ? 'mixed' : 'false';
  }
  // ids 묶음(단원 또는 섹션 하나)을 켜고 끈다. 선택 안 된 과목에서 누르면 그 묶음만 켜진 채로 과목을 선택한다
  function toggleSections(s, ids, allIds, key) {
    if (store.sel.indexOf(s) < 0) {
      setSubject(s, true);
      allIds.forEach(function (k) { if (ids.indexOf(k) < 0) store.off[k] = 1; else delete store.off[k]; });
    } else {
      var allOn = ids.every(function (k) { return !store.off[k]; });
      ids.forEach(function (k) { if (allOn) store.off[k] = 1; else delete store.off[k]; });
      // 마지막 섹션까지 끄면 과목 선택도 해제
      if (allIds.every(function (k) { return store.off[k]; })) { setSubject(s, false); clearOff(allIds); }
    }
    save();
    focusKey = key;
    renderHome();
  }
  function secButton(cls, label, ids, s, allIds, inSel, stats, key) {
    var n = 0, seen = 0;
    ids.forEach(function (k) { var x = stats[k]; if (x) { n += x.n; seen += x.seen; } });
    var b = make('button', cls);
    b.type = 'button';
    b.dataset.focus = key;
    b.setAttribute('role', 'checkbox');
    b.setAttribute('aria-checked', inSel ? checkState(ids) : 'false');
    var chk = make('span', 'mini-check');
    chk.innerHTML = CHECK_SVG;
    b.appendChild(chk);
    b.appendChild(make('span', 'sec-name', label));
    b.appendChild(make('span', 'sec-cnt', seen + '/' + n));
    b.setAttribute('aria-label', label + ', ' + n + '문항 중 ' + seen + '문항 풀었음');
    b.addEventListener('click', function () { toggleSections(s, ids, allIds, key); });
    return b;
  }
  function renderSecPanel(s, units, allIds, inSel, stats) {
    var p = make('div', 'sec-panel');
    p.id = 'secPanel' + s;
    p.appendChild(make('p', 'sec-hint', '숫자는 푼 문항/전체 문항이에요. 단원을 누르면 그 단원 섹션을 한꺼번에 고르거나 풀어요.'));
    units.forEach(function (u) {
      var ids = u.sections.map(function (x) { return x.id; });
      var g = make('div', 'unit-group');
      g.appendChild(secButton('unit-btn', u.name, ids, s, allIds, inSel, stats, 'u-' + u.id));
      if (u.id !== noSecId(s)) {
        u.sections.forEach(function (x) {
          g.appendChild(secButton('sec-btn', x.name, [x.id], s, allIds, inSel, stats, 's-' + x.id));
        });
      }
      p.appendChild(g);
    });
    return p;
  }

  function newDeck() {
    var ids = shuffle(pool(store.mode, store.sel).map(function (q) { return q.id; }));
    store.deck = { key: selKey(), ids: ids, pos: 0, sess: { n: 0, c: 0, sub: {} } };
    save();
  }

  /* ---------- 문제 화면 ---------- */
  function startQuiz(fresh) {
    if (gate !== 'ready' || !BANK.length) { renderHome(); return; }
    var d = store.deck;
    if (fresh || !d || d.key !== selKey() || d.pos >= d.ids.length) newDeck();
    if (!store.deck.ids.length) { toast('해당하는 문제가 없어요'); renderHome(); return; }
    nextQuestion();
  }

  function nextQuestion() {
    var d = store.deck;
    while (d.pos < d.ids.length && !BY_ID[d.ids[d.pos]]) d.pos++; // 삭제된 문항 건너뛰기
    if (d.pos >= d.ids.length) { renderDone(); return; }
    cur = BY_ID[d.ids[d.pos]];
    picked = 0;
    checked = false;
    renderQuestion();
  }

  function renderQuestion() {
    view = 'quiz';
    show(el.quiz);
    el.btnHome.hidden = false;
    el.sessionStat.hidden = false;
    el.progressWrap.hidden = false;
    el.btnStar.hidden = false;
    el.btnSecondary.hidden = true;

    var q = cur, d = store.deck;
    el.qSubject.textContent = SUBJECTS[q.subject].name;
    el.qArea.textContent = (q.source ? '[교안 ' + q.source + '] ' : '') + q.area + (q.chapter && q.chapter !== q.area ? ' · ' + q.chapter : '');
    el.qLevel.textContent = '';
    for (var i = 1; i <= 3; i++) el.qLevel.appendChild(make('i', i <= (q.difficulty || 2) ? 'on' : ''));
    el.qLevel.setAttribute('aria-label', '난이도 ' + (q.difficulty || 2) + '/3');
    el.qNo.textContent = (d.pos + 1) + '.';
    el.qText.textContent = q.question;
    el.qBox.hidden = !q.box;
    el.qBox.textContent = q.box || '';

    el.choices.textContent = '';
    q.choices.forEach(function (text, idx) {
      var li = make('li');
      var b = make('button', 'choice');
      b.type = 'button';
      b.dataset.n = idx + 1;
      b.appendChild(make('span', 'num', String(idx + 1)));
      b.appendChild(make('span', 'ctext', text));
      b.addEventListener('click', function () { pick(idx + 1); });
      li.appendChild(b);
      el.choices.appendChild(li);
    });

    el.result.hidden = true;
    updateStar();
    updateSession();
    updatePrimary();
    window.scrollTo(0, 0);
  }

  function pick(n) {
    if (checked) return;
    picked = n;
    Array.prototype.forEach.call(el.choices.querySelectorAll('.choice'), function (b) {
      b.classList.toggle('selected', +b.dataset.n === n);
    });
    updatePrimary();
  }

  function check() {
    if (checked || !picked) return;
    checked = true;
    var q = cur, ok = picked === q.answer, d = store.deck;

    var h = store.hist[q.id] || { n: 0, c: 0, last: 0 };
    h.n++; if (ok) h.c++; h.last = ok ? 1 : 0;
    store.hist[q.id] = h;
    d.sess.n++; if (ok) d.sess.c++;
    var sb = d.sess.sub[q.subject] || [0, 0];
    sb[0]++; if (ok) sb[1]++;
    d.sess.sub[q.subject] = sb;
    d.pos++;
    save();

    Array.prototype.forEach.call(el.choices.querySelectorAll('.choice'), function (b) {
      var n = +b.dataset.n;
      b.disabled = true;
      b.classList.remove('selected');
      if (n === q.answer) b.classList.add('correct');
      else if (n === picked) b.classList.add('wrong');
      else b.classList.add('dim');
    });

    el.resultHead.className = 'result-head ' + (ok ? 'ok' : 'bad');
    el.resultHead.textContent = '';
    el.resultHead.appendChild(make('span', 'badge', ok ? '✓' : '✕'));
    el.resultHead.appendChild(make('span', null, ok ? '정답입니다' : '오답입니다'));
    if (!ok) el.resultHead.appendChild(make('span', 'sub', '정답 ' + NUMS[q.answer - 1] + ' · 선택 ' + NUMS[picked - 1]));
    el.explain.textContent = q.explanation || '';
    el.ref.textContent = q.ref ? '근거: ' + q.ref : '';
    el.ref.hidden = !q.ref;
    el.result.hidden = false;

    updateSession();
    updatePrimary();
    // 작은 화면에서 해설이 보이도록 스크롤
    setTimeout(function () {
      var r = el.result.getBoundingClientRect();
      var barTop = window.innerHeight - document.querySelector('.actionbar').offsetHeight;
      if (r.top > barTop - 80) window.scrollBy({ top: r.top - 120, behavior: 'smooth' });
    }, 30);
  }

  function updatePrimary() {
    if (view !== 'quiz') return;
    if (checked) {
      var last = store.deck.pos >= store.deck.ids.length;
      el.btnPrimary.textContent = last ? '결과 보기' : '다음 문제';
      el.btnPrimary.disabled = false;
    } else {
      el.btnPrimary.textContent = picked ? '정답 확인' : '보기를 선택하세요';
      el.btnPrimary.disabled = !picked;
    }
  }

  function updateSession() {
    var d = store.deck, s = d.sess;
    el.sessionStat.innerHTML = '';
    el.sessionStat.appendChild(document.createTextNode('정답 '));
    el.sessionStat.appendChild(make('b', null, s.c + '/' + s.n));
    if (s.n) el.sessionStat.appendChild(document.createTextNode(' · ' + pct(s.c, s.n) + '%'));
    el.progressBar.style.width = (d.ids.length ? d.pos / d.ids.length * 100 : 0) + '%';
  }

  function updateStar() {
    var on = !!store.star[cur.id];
    el.btnStar.setAttribute('aria-pressed', on ? 'true' : 'false');
    el.btnStar.setAttribute('aria-label', on ? '별표 해제' : '별표 표시');
  }

  /* ---------- 완료 화면 ---------- */
  function renderDone() {
    view = 'done';
    show(el.done);
    el.btnHome.hidden = false;
    el.btnStar.hidden = true;
    el.progressBar.style.width = '100%';
    var s = store.deck.sess;
    el.doneScore.textContent = s.n ? (s.n + '문항 중 ' + s.c + '문항 정답 · 정답률 ' + pct(s.c, s.n) + '%') : '';
    el.doneSubjects.textContent = '';
    [1, 2, 3, 4].forEach(function (k) {
      var v = s.sub[k];
      if (!v) return;
      var row = make('div', pct(v[1], v[0]) < 40 ? 'fail' : '');
      row.appendChild(make('span', null, SUBJECTS[k].name + ' ' + SUBJECTS[k].title));
      row.appendChild(make('span', null, v[1] + '/' + v[0] + ' (' + pct(v[1], v[0]) + '%' + (pct(v[1], v[0]) < 40 ? ' 과락권' : '') + ')'));
      el.doneSubjects.appendChild(row);
    });
    el.btnSecondary.hidden = false;
    el.btnSecondary.textContent = '처음으로';
    el.btnPrimary.disabled = false;
    el.btnPrimary.textContent = '다시 섞어서 풀기';
  }

  /* ---------- 공통 ---------- */
  function show(v) {
    [el.home, el.quiz, el.done].forEach(function (x) { x.hidden = x !== v; });
  }

  el.btnPrimary.addEventListener('click', function () {
    if (view === 'home' && gate !== 'ready') {
      if (gate === 'guest') login();
      else if (gate === 'pending' || gate === 'error') window.Cloud.retry();
      return;
    }
    if (view === 'home') startQuiz(false);
    else if (view === 'quiz') { if (checked) nextQuestion(); else check(); }
    else if (view === 'done') {
      startQuiz(true);
      if (view === 'home') toast('해당하는 문제가 없어요');
    }
  });
  el.btnSecondary.addEventListener('click', function () {
    if (view === 'home' && gate !== 'ready') return;
    if (view === 'home') startQuiz(true);
    else renderHome();
  });
  el.btnHome.addEventListener('click', renderHome);
  el.btnStar.addEventListener('click', function () {
    if (!cur) return;
    if (store.star[cur.id]) delete store.star[cur.id]; else store.star[cur.id] = 1;
    save();
    updateStar();
    toast(store.star[cur.id] ? '별표 문제에 추가했어요' : '별표를 해제했어요');
  });
  el.btnSelectAll.addEventListener('click', function () {
    var allOn = store.sel.length === 4 && !Object.keys(store.off).length;
    store.sel = allOn ? [] : [1, 2, 3, 4];
    store.off = {};
    save();
    renderHome();
  });
  el.btnReset.addEventListener('click', function () {
    if (!window.confirm('푼 기록, 오답, 별표를 모두 지울까요?' + (window.Cloud && window.Cloud.isSynced() ? '\n(내 계정에 저장된 기록도 지워져요)' : ''))) return;
    store.hist = {}; store.star = {}; store.deck = null;
    save();
    renderHome();
    toast('학습 기록을 초기화했어요');
  });

  document.addEventListener('keydown', function (e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (view === 'quiz' && !checked && e.key >= '1' && e.key <= '4') { pick(+e.key); e.preventDefault(); return; }
    if (e.key !== 'Enter' || el.btnPrimary.disabled) return;
    var a = document.activeElement;
    var onButton = a && a.tagName === 'BUTTON';
    // 문제 화면에서는 보기에 포커스가 있어도 Enter = 확인/다음
    if (!onButton || (view === 'quiz' && a.classList.contains('choice'))) {
      el.btnPrimary.click(); e.preventDefault();
    }
  });

  /* ---------- 계정 ---------- */
  var acc = { block: $('accountBlock'), title: $('accountTitle'), desc: $('accountDesc'), btn: $('btnLogin'), btnText: $('btnLoginText') };

  function renderAccount() {
    var user = gateInfo.user || null;
    acc.block.hidden = false;
    acc.btn.hidden = gate === 'init' || gate === 'unavailable';
    acc.btn.disabled = false;
    acc.btnText.textContent = user ? '로그아웃' : 'Google로 로그인';
    acc.title.textContent = user ? (user.displayName || '로그인됨') + ' 님' : '로그인이 필요해요';
    var msg = {
      init: '로그인 상태를 확인하고 있어요.',
      unavailable: window.location.protocol === 'file:'
        ? '파일로 직접 열면 로그인할 수 없어요. 배포된 주소(https)로 접속해 주세요.'
        : '로그인 기능을 불러오지 못했어요. 네트워크를 확인하고 새로고침해 주세요.',
      guest: '문제는 승인된 Google 계정으로 로그인해야 볼 수 있어요.',
      loading: '승인 여부를 확인하고 문제를 불러오고 있어요.',
      pending: '아직 승인되지 않은 계정이에요' + (user && user.email ? ' (' + user.email + ')' : '') + '. 관리자에게 이 이메일의 승인을 요청한 뒤 다시 확인해 주세요.',
      error: '문제를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.',
      ready: gateInfo.progressError
        ? '기록을 불러오지 못해 저장을 멈췄어요. 새로고침 후 다시 시도해 주세요.'
        : '푼 기록·오답·별표가 내 계정에 자동 저장돼요.'
    };
    acc.desc.textContent = msg[gate] || '';
  }

  function login() {
    var C = window.Cloud;
    if (!C || !C.available) return;
    acc.btn.disabled = true;
    C.login().catch(function (e) {
      acc.btn.disabled = false;
      if (e && e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') {
        toast(e.code === 'auth/unauthorized-domain' ? '이 주소는 로그인 허용 도메인이 아니에요' : '로그인하지 못했어요');
      }
    });
  }

  acc.btn.addEventListener('click', function () {
    var C = window.Cloud;
    if (C && C.user()) C.logout();
    else login();
  });

  if (window.Cloud) {
    window.Cloud.onChange(function (info) {
      var prev = gate;
      gate = info.state;
      gateInfo = info;
      if (gate === 'ready') {
        // 승인된 계정: 받은 문제와 그 계정의 기록으로 교체
        setBank(info.bank);
        store = normalize(info.progress || null);
      } else {
        // 그 밖의 상태: 메모리에 있던 문제·기록을 모두 비움 (로그아웃·승인 취소 시 화면에 남지 않게)
        setBank([]);
        store = normalize(null);
      }
      cur = null;
      renderHome();
      renderAccount();
      updateFormula();
      if (gate === 'pending' && prev === 'loading' && info.user) toast('아직 승인되지 않은 계정이에요');
    });
  }

  /* ---------- 화면 테마(기본 / 엑셀) ---------- */
  // 학습 기록과 무관한 화면 설정이라 이 값만 브라우저(localStorage)에 남긴다
  var SKIN_KEY = 'dqz.skin';
  var skinEl = { btn: $('btnSkin'), text: $('btnSkinText'), rows: $('xlRows'), name: $('xlName'), formula: $('xlFormula') };
  var themeMeta = document.querySelector('meta[name="theme-color"]');
  var baseTitle = document.title;
  var baseColor = themeMeta ? themeMeta.getAttribute('content') : '';
  var skin = document.documentElement.getAttribute('data-skin') === 'excel' ? 'excel' : 'default';

  function buildRows() {
    if (skinEl.rows.firstChild) return;
    var f = document.createDocumentFragment();
    for (var i = 1; i <= 500; i++) f.appendChild(make('span', null, String(i)));
    skinEl.rows.appendChild(f);
  }
  function updateFormula() {
    if (skin !== 'excel') return;
    var q = view === 'quiz' && cur;
    skinEl.name.textContent = q ? 'B' + (picked ? picked + 1 : 1) : 'A1';
    skinEl.formula.textContent = q ? cur.question : '파생상품 자문인력 퀴즈';
  }
  function applySkin() {
    var on = skin === 'excel';
    if (on) { document.documentElement.setAttribute('data-skin', 'excel'); buildRows(); }
    else document.documentElement.removeAttribute('data-skin');
    skinEl.btn.setAttribute('aria-pressed', String(on));
    skinEl.btn.title = on ? '기본 화면으로 보기' : '엑셀 화면으로 보기';
    skinEl.text.textContent = on ? '기본' : '엑셀';
    document.title = on ? '파생상품 자문인력.xlsx - Excel' : baseTitle;
    if (themeMeta) themeMeta.setAttribute('content', on ? '#217346' : baseColor);
    updateFormula();
  }
  skinEl.btn.addEventListener('click', function () {
    skin = skin === 'excel' ? 'default' : 'excel';
    try { localStorage.setItem(SKIN_KEY, skin); } catch (e) { /* 저장 못 해도 이번 화면에는 적용 */ }
    applySkin();
  });
  // 문제·선택이 바뀔 때 수식 입력줄도 따라가게
  [el.choices, el.home, el.btnPrimary, el.btnSecondary, el.btnHome].forEach(function (x) {
    x.addEventListener('click', function () { setTimeout(updateFormula, 0); });
  });
  document.addEventListener('keydown', function () { setTimeout(updateFormula, 0); });

  /* ---------- 시작 ---------- */
  applySkin();
  renderDday();
  renderHome();
  renderAccount();
})();
