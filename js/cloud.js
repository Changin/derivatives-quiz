/* 구글 로그인 + 승인 확인 + 문제·진행 현황 불러오기 (Firebase Auth + Firestore)
 * - 로그인 X: 문제를 불러오지 않음 (게스트는 문제를 볼 수 없음)
 * - 로그인 O: Firestore 보안 규칙이 승인 명단(allowedUsers/{이메일})을 확인한 뒤에만 questions 를 내려줌
 *             승인되지 않은 계정은 permission-denied → 'pending'
 * - 진행 현황: users/{uid} 문서 하나에 저장 (이름·이메일은 저장하지 않음)
 *
 * onChange(cb) 의 cb(info) 형태
 *   info.state: 'unavailable' | 'guest' | 'loading' | 'pending' | 'ready' | 'error'
 *   info.user, info.bank(문제 배열), info.progress(저장된 진행 현황), info.progressError, info.error
 */
(function () {
  'use strict';

  var cfg = window.FIREBASE_CONFIG || {};
  var configured = !!(window.firebase && cfg.apiKey && cfg.projectId && cfg.apiKey.indexOf('YOUR_') !== 0 && cfg.projectId.indexOf('YOUR_') !== 0);
  var auth = null, db = null, user = null, ready = false;
  var listener = null, timer = null, pending = null, seq = 0;

  function emit(state, extra) {
    if (!listener) return;
    var info = { user: user, state: state };
    if (extra) for (var k in extra) info[k] = extra[k];
    listener(info);
  }

  function flush() {
    clearTimeout(timer); timer = null;
    if (!user || !ready || !pending) return;
    var data = pending; pending = null;
    db.collection('users').doc(user.uid).set({ data: JSON.stringify(data), updatedAt: Date.now() }).catch(function () {
      pending = pending || data; // 실패하면 다음 저장 때 다시 시도
    });
  }

  /* questions 컬렉션의 문서(원본 파일 하나당 문서 하나, data = 문항 배열 JSON)를 이름순으로 합친다 */
  function parseBank(snap) {
    var docs = snap.docs.slice().sort(function (a, b) { return a.id < b.id ? -1 : a.id > b.id ? 1 : 0; });
    var list = [];
    docs.forEach(function (d) {
      try {
        var items = JSON.parse(d.data().data);
        if (Array.isArray(items)) list = list.concat(items);
      } catch (e) { /* 깨진 문서는 건너뜀 */ }
    });
    return list;
  }

  /* 현재 로그인 계정 기준으로 문제와 진행 현황을 불러온다. 도중에 계정이 바뀌면 이전 결과는 버린다 */
  function load() {
    var my = ++seq, u = user;
    ready = false; pending = null;
    if (!u) { emit('guest'); return; }
    emit('loading');
    db.collection('questions').get().then(function (snap) {
      if (my !== seq) return;
      var bank = parseBank(snap);
      if (!bank.length) { emit('error', { error: { code: 'empty' } }); return; }
      return db.collection('users').doc(u.uid).get().then(function (s) {
        if (my !== seq) return;
        var d = null;
        try { d = s.exists ? JSON.parse(s.data().data) : null; } catch (e) { d = null; }
        ready = true;
        emit('ready', { bank: bank, progress: d });
      }, function (e) {
        if (my !== seq) return;
        // 문제는 받았지만 기록을 못 불러옴 → 덮어쓰지 않도록 저장은 잠근 채(ready=false) 풀이만 허용
        emit('ready', { bank: bank, progress: null, progressError: e });
      });
    }).catch(function (e) {
      if (my !== seq) return;
      emit(e && e.code === 'permission-denied' ? 'pending' : 'error', { error: e });
    });
  }

  window.Cloud = {
    available: configured,
    user: function () { return user; },
    isSynced: function () { return !!user && ready; },

    /* cb(info) — 로그인·승인·불러오기 상태가 바뀔 때마다 호출 */
    onChange: function (cb) {
      listener = cb;
      if (!configured) { emit('unavailable'); return; }
      try {
        firebase.initializeApp(cfg);
        auth = firebase.auth();
        db = firebase.firestore();
      } catch (e) { configured = false; emit('unavailable', { error: e }); return; }
      auth.getRedirectResult().catch(function () { /* 무시 */ });
      auth.onAuthStateChanged(function (u) {
        flush();
        user = u;
        load();
      });
    },

    /* 승인 대기·불러오기 실패 상태에서 다시 시도 */
    retry: function () { if (configured && user) load(); },

    login: function () {
      if (!configured) return Promise.reject(new Error('not-configured'));
      var p = new firebase.auth.GoogleAuthProvider();
      p.setCustomParameters({ prompt: 'select_account' });
      return auth.signInWithPopup(p).catch(function (e) {
        if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) {
          return auth.signInWithRedirect(p);
        }
        throw e;
      });
    },
    logout: function () { flush(); return auth ? auth.signOut() : Promise.resolve(); },

    /* 변경된 상태를 잠시 모았다가 저장 (로그인 + 승인 + 불러오기 성공 시에만) */
    save: function (state) {
      if (!user || !ready) return;
      pending = state;
      clearTimeout(timer);
      timer = setTimeout(flush, 800);
    },
    flush: flush
  };

  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', function () { if (document.hidden) flush(); });
})();
