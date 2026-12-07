/* 구글 로그인 + 계정별 진행 현황 저장 (Firebase Auth + Firestore)
 * - 로그인 O: users/{uid} 문서 하나에 진행 현황 저장 (이름·이메일은 저장하지 않음)
 * - 로그인 X: 아무것도 저장하지 않음 (메모리에서만 동작)
 */
(function () {
  'use strict';

  var cfg = window.FIREBASE_CONFIG || {};
  var configured = !!(window.firebase && cfg.apiKey && cfg.projectId && cfg.apiKey.indexOf('YOUR_') !== 0 && cfg.projectId.indexOf('YOUR_') !== 0);
  var auth = null, db = null, user = null, ready = false;
  var listener = null, timer = null, pending = null;

  function docRef() { return db.collection('users').doc(user.uid); }

  function notify(err) { if (listener) listener(user, err || null); }

  function flush() {
    clearTimeout(timer); timer = null;
    if (!user || !ready || !pending) return;
    var data = pending; pending = null;
    docRef().set({ data: JSON.stringify(data), updatedAt: Date.now() }).catch(function () {
      pending = pending || data; // 실패하면 다음 저장 때 다시 시도
    });
  }

  window.Cloud = {
    available: configured,
    user: function () { return user; },
    isSynced: function () { return !!user && ready; },

    /* cb(user|null, error|null) — 로그인 상태가 바뀔 때마다 호출 */
    onChange: function (cb) {
      listener = cb;
      if (!configured) { cb(null, null); return; }
      try {
        firebase.initializeApp(cfg);
        auth = firebase.auth();
        db = firebase.firestore();
      } catch (e) { cb(null, e); return; }
      auth.getRedirectResult().catch(function () { /* 무시 */ });
      auth.onAuthStateChanged(function (u) {
        flush();
        user = u; ready = false; pending = null;
        if (!u) { notify(); return; }
        docRef().get().then(function (snap) {
          var d = null;
          try { d = snap.exists ? JSON.parse(snap.data().data) : null; } catch (e) { d = null; }
          ready = true;
          listener(user, null, d);
        }).catch(function (e) {
          ready = false; // 불러오지 못했으면 덮어쓰지 않도록 저장 잠금
          notify(e);
        });
      });
    },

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

    /* 변경된 상태를 잠시 모았다가 저장 (로그인 + 불러오기 성공 시에만) */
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
