/* iDIRECTOR account isolation + open access (msg071, test-mode-70).
   Sign-in is suspended as a requirement (Billy direct): a signed-out
   visitor gets the full working workspace under a per-browser
   anonymous test identity (localStorage anon id, no secret). Account-
   owned localStorage keys are scoped by auth sub when signed in, else
   by 'anon:<id>'; neither scope can read the other, so no account or
   other visitor data is shown. Optional sign-in stays available and
   switches scope on reload. Legacy unscoped state is quarantined:
   invisible until its signed-in owner explicitly claims it. */
(function () {
  'use strict';
  var SUPABASE_URL = 'https://qwcaedittggnpkdoqzhk.supabase.co';
  var PUBLISHABLE = 'sb_publishable_15eorZK4HYm-MhkJ08pMjA_P4GLCtnJ';
  var SESSION_KEY = 'idirector-auth-session-v1';
  var CLAIM_KEY = 'idirector-legacy-claim-v1';
  var ANON_KEY = 'idirector-anon-id-v1';
  var _origGet = (typeof Storage !== 'undefined' && Storage.prototype && Storage.prototype.getItem)
    ? Storage.prototype.getItem
    : localStorage.getItem;
  var _origSet = (typeof Storage !== 'undefined' && Storage.prototype && Storage.prototype.setItem)
    ? Storage.prototype.setItem
    : localStorage.setItem;
  var _origRemove = (typeof Storage !== 'undefined' && Storage.prototype && Storage.prototype.removeItem)
    ? Storage.prototype.removeItem
    : localStorage.removeItem;
  var raw = {
    get: function (k) { return _origGet.call(localStorage, k); },
    set: function (k, v) { _origSet.call(localStorage, k, v); },
    remove: function (k) { _origRemove.call(localStorage, k); }
  };
  var ephemeralAnonId = null;
  function newAnonId() {
    return (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
      : 'anon-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 14) + Math.random().toString(36).slice(2, 10);
  }
  function anonId() {
    try {
      var id = raw.get(ANON_KEY);
      if (!id || !/^[A-Za-z0-9][A-Za-z0-9-]{15,63}$/.test(id)) {
        id = newAnonId();
        raw.set(ANON_KEY, id);
      }
      return id;
    } catch (e) {
      /* Storage blocked: a per-page-load random id, never a shared
         constant -- a constant would merge every storage-blocked
         browser into one anonymous workspace. */
      if (!ephemeralAnonId) ephemeralAnonId = newAnonId();
      return ephemeralAnonId;
    }
  }
  function principalSub() {
    var s = session();
    return s && s.sub ? s.sub : 'anon:' + anonId();
  }
  function session() {
    try { var s = JSON.parse(raw.get(SESSION_KEY) || 'null');
      if (!s || !s.sub) return null;
      var exp = s.expires_at || (decodeSub(s.access_token || '') || {}).exp;
      if (!exp || exp * 1000 <= Date.now()) { refresh(s); return null; }
      return s; } catch (e) { return null; }
  }
  var refreshing = false;
  function refresh(s) {
    if (refreshing || !s.refresh_token) return; refreshing = true;
    fetch(SUPABASE_URL + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST', headers: { 'content-type': 'application/json', apikey: PUBLISHABLE },
      body: JSON.stringify({ refresh_token: s.refresh_token })
    }).then(function (r) { return r.json(); }).then(function (d) {
      if (d && d.access_token) {
        var dec = decodeSub(d.access_token) || {};
        raw.set(SESSION_KEY, JSON.stringify({ access_token: d.access_token, refresh_token: d.refresh_token || s.refresh_token, sub: s.sub, email: s.email, name: dec.name || s.name || null, provider: s.provider || null, expires_at: dec.exp }));
        try { sessionStorage.setItem('idirector-workspace-endpoint-token', d.access_token); } catch (e) {}
        location.reload();
      } else { raw.remove(SESSION_KEY); try { sessionStorage.removeItem('idirector-workspace-endpoint-token'); } catch (e) {} location.reload(); }
    }).catch(function () { refreshing = false; });
  }
  function decodeSub(token) {
    try {
      var p = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      var md = p.user_metadata || {};
      return { sub: p.sub, email: p.email || null, exp: p.exp,
        name: md.full_name || md.name || md.display_name || null };
    } catch (e) { return null; }
  }
  function b64url(buf){var b='';new Uint8Array(buf).forEach(function(c){b+=String.fromCharCode(c);});return btoa(b).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
  function googleOAuth() {
    var verifier=b64url(crypto.getRandomValues(new Uint8Array(32)).buffer);
    try{sessionStorage.setItem('idirector-pkce-verifier',verifier);}catch(e){}
    crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)).then(function(h){
      location.href=SUPABASE_URL+'/auth/v1/authorize?provider=google&prompt=select_account&code_challenge='+b64url(h)+'&code_challenge_method=s256&redirect_to='+encodeURIComponent('https://getidirector.com/');
    });
  }
  window.__idirectorGoogleOAuth = googleOAuth;

  /* p0-fixround F5 account recovery: Forgot password sends a Supabase
     reset email to the entered address; the reply is always the same
     generic sent message whether or not the account exists (no
     enumeration leak). A recovery link returns with type=recovery and
     lands on a set-new-password form; an expired/used link names that
     state and points back to Forgot password for a fresh link. No
     password is handled anywhere except the Director typing it into
     this form and Supabase Auth receiving it over TLS. */
  /* __passwordRecovery:start */
  var __genericResetSentMessage = 'If an account exists for that email, a password reset link is on its way. Check your inbox and spam folder; the link expires, so request a fresh one if it stops working.';
  var __recoveryExpiredMessage = 'That password reset link has expired or was already used. Enter your email and choose Forgot password to get a fresh link.';
  function __resetEmailRequest(email) {
    var e = String(email || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return null;
    return { method: 'POST',
      path: '/auth/v1/recover?redirect_to=' + encodeURIComponent('https://getidirector.com/'),
      body: { email: e } };
  }
  function __recoveryState(hash, search) {
    var h = new URLSearchParams(String(hash || '').replace(/^#/, ''));
    var q = new URLSearchParams(String(search || '').replace(/^\?/, ''));
    var err = h.get('error_description') || q.get('error_description') || '';
    var code = h.get('error_code') || q.get('error_code') || '';
    if (/expired|otp_expired/i.test(code + ' ' + err))
      return { type: 'expired', message: __recoveryExpiredMessage };
    if (h.get('type') === 'recovery' && h.get('access_token'))
      return { type: 'recovery', token: h.get('access_token'),
        refreshToken: h.get('refresh_token') || null };
    if (err && /recovery|reset|password/i.test(err))
      return { type: 'error', message: 'Password reset stopped: ' + err + ' Enter your email and choose Forgot password to try again.' };
    return null;
  }
  /* __passwordRecovery:end */
  function requestPasswordReset(email, msg) {
    var req = __resetEmailRequest(email);
    if (!req) return msg('Enter your account email first, then choose Forgot password.');
    msg('Sending password reset email…');
    fetch(SUPABASE_URL + req.path, {
      method: req.method,
      headers: { 'content-type': 'application/json', apikey: PUBLISHABLE },
      body: JSON.stringify(req.body)
    }).then(function (r) {
      if (r.status === 429) return msg('Too many reset emails just now. Wait a few minutes, then choose Forgot password again.');
      msg(__genericResetSentMessage);
    }).catch(function () {
      msg('Password reset email could not be sent — connection problem. Check your connection and choose Forgot password again.');
    });
  }
  /* Email one-time-code sign-in: for existing accounts whose password
     is lost and whose reset link cannot be opened. Generic sent reply
     (no enumeration), create_user:false so no new account is made. */
  var __genericCodeSentMessage = 'If an account exists for that email, a sign-in code is on its way. Enter the code from the email below.';
  function __codeEmailRequest(email) {
    var e = String(email || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return null;
    return { method: 'POST', path: '/auth/v1/otp',
      body: { email: e, create_user: false } };
  }
  function __codeVerifyRequest(email, code) {
    var e = String(email || '').trim();
    var rawCode = String(code || '').trim();
    var c = rawCode.replace(/\s+/g, '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return null;
    if (/^\d{6,10}$/.test(c))
      return { method: 'POST', path: '/auth/v1/verify',
        body: { type: 'email', email: e, token: c } };
    /* Email may contain a link instead of a digit code: accept the
       pasted link (or its token_hash) and verify server-side, so
       nobody has to open the link in a browser. */
    var m = rawCode.match(/token_hash=([A-Za-z0-9._~%+-]+)/) || rawCode.match(/[?&]token=([A-Za-z0-9._~%+-]+)/);
    var th = null;
    try { th = m ? decodeURIComponent(m[1]) : (/^[A-Fa-f0-9]{32,}$/.test(c) ? c : null); } catch (e) { th = null; }
    if (th) {
      var t = rawCode.match(/[?&]type=([a-z]+)/);
      var types = t ? [t[1]] : ['email', 'magiclink', 'recovery'];
      return { method: 'POST', path: '/auth/v1/verify', tokenHash: th, types: types };
    }
    return null;
  }
  function requestEmailCode(email, msg) {
    var req = __codeEmailRequest(email);
    if (!req) return msg('Enter your account email first, then choose Email me a sign-in code.');
    msg('Sending sign-in code…');
    fetch(SUPABASE_URL + req.path, {
      method: req.method,
      headers: { 'content-type': 'application/json', apikey: PUBLISHABLE },
      body: JSON.stringify(req.body)
    }).then(function (r) {
      if (r.status === 429) return msg('Too many code emails just now. Wait a few minutes, then try again.');
      msg(__genericCodeSentMessage);
      var slot = document.getElementById('ida-code-slot');
      if (slot) slot.style.display = 'inline-flex';
      var inp = document.getElementById('ida-code-in'); if (inp) inp.focus();
    }).catch(function () {
      msg('Sign-in code could not be sent — connection problem. Check your connection and try again.');
    });
  }
  function verifyEmailCode(email, code, msg) {
    var req = __codeVerifyRequest(email, code);
    if (!req) return msg('Enter your email and the code from the email, or paste the whole sign-in link from the email.');
    msg('Checking code…');
    var bodies = req.tokenHash
      ? req.types.map(function (t) { return { type: t, token_hash: req.tokenHash }; })
      : [req.body];
    var attempt = function (i) {
      return fetch(SUPABASE_URL + req.path, {
        method: req.method,
        headers: { 'content-type': 'application/json', apikey: PUBLISHABLE },
        body: JSON.stringify(bodies[i])
      }).then(function (r) { return r.json().then(function (d) { return { ok: r.ok, status: r.status, d: d }; }); })
        .then(function (r) {
          if ((!r.ok || !r.d || !r.d.access_token) && r.status !== 429 && i + 1 < bodies.length)
            return attempt(i + 1);
          return r;
        });
    };
    attempt(0)
      .then(function (r) {
        if (!r.ok || !r.d || !r.d.access_token) {
          if (r.status === 429) return msg('Too many code tries just now. Wait a few minutes, then request a fresh code.');
          return msg('That code did not work. Check it and try again, or request a fresh code.');
        }
        var dec = decodeSub(r.d.access_token) || {};
        if (!dec.sub || (r.d.user && r.d.user.id && r.d.user.id !== dec.sub)) return msg('Code stopped: invalid session. Request a fresh code.');
        try { sessionStorage.removeItem('idirector-recovery-token'); sessionStorage.removeItem('idirector-recovery-error'); } catch (e) {}
        raw.set(SESSION_KEY, JSON.stringify({
          access_token: r.d.access_token, refresh_token: r.d.refresh_token || null,
          sub: (r.d.user && r.d.user.id) || dec.sub,
          email: (r.d.user && r.d.user.email) || dec.email,
          name: dec.name || null, provider: 'email-code',
          expires_at: r.d.expires_at || dec.exp }));
        try { sessionStorage.setItem('idirector-workspace-endpoint-token', r.d.access_token); } catch (e) {}
        msg('Signed in. Loading your workspace…');
        setTimeout(function () { location.reload(); }, 400);
      }).catch(function () {
        msg('Code check could not reach the server. Check your connection and try again.');
      });
  }
  function updateRecoveredPassword(token, password, msg) {
    if (!password) return msg('Enter a new password first.');
    msg('Updating password…');
    fetch(SUPABASE_URL + '/auth/v1/user', {
      method: 'PUT',
      headers: { 'content-type': 'application/json', apikey: PUBLISHABLE,
        authorization: 'Bearer ' + token },
      body: JSON.stringify({ password: password })
    }).then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (r) {
        if (!r.ok) return msg('Password update stopped: ' +
          ((r.d && (r.d.msg || r.d.message || r.d.error_description)) || 'the reset link may have expired — request a fresh one with Forgot password.'));
        var dec = decodeSub(token) || {};
        raw.set(SESSION_KEY, JSON.stringify({ access_token: token,
          refresh_token: null, sub: (r.d && r.d.id) || dec.sub,
          email: (r.d && r.d.email) || dec.email, name: dec.name || null,
          expires_at: dec.exp }));
        try { sessionStorage.removeItem('idirector-recovery-token'); } catch (e) {}
        msg('Password updated. Signing you in…');
        setTimeout(function () { location.reload(); }, 600);
      }).catch(function () {
        msg('Password update could not reach the server. Check your connection and try again; if the link expired, request a fresh one with Forgot password.');
      });
  }
  (function captureOAuth() {
    try {
      var __rec=__recoveryState(location.hash,location.search);
      if(__rec&&__rec.type==='recovery'){try{sessionStorage.setItem('idirector-recovery-token',__rec.token);}catch(e){} history.replaceState(null,'',location.pathname);return;}
      if(__rec&&(__rec.type==='expired'||__rec.type==='error')){try{sessionStorage.setItem('idirector-recovery-error',__rec.message);}catch(e){} history.replaceState(null,'',location.pathname);return;}
      if(location.hash&&location.hash.indexOf('access_token')!==-1){var __h=new URLSearchParams(location.hash.replace(/^#/,'')),__at=__h.get('access_token'),__dec=__at&&decodeSub(__at);if(__dec&&__dec.sub&&__dec.exp*1000>Date.now()){raw.set(SESSION_KEY,JSON.stringify({access_token:__at,refresh_token:__h.get('refresh_token')||null,sub:__dec.sub,email:__dec.email,name:__dec.name||null,provider:'email-link',expires_at:__dec.exp}));try{sessionStorage.setItem('idirector-workspace-endpoint-token',__at);}catch(e){}}history.replaceState(null,'',location.pathname+location.search);} var q=new URLSearchParams(location.search||'');
      var err=q.get('error_description')||q.get('error');
      if(err){sessionStorage.setItem('idirector-oauth-error',err);history.replaceState(null,'',location.pathname);return;}
      var code=q.get('code'); if(!code) return;
      var verifier=null; try{verifier=sessionStorage.getItem('idirector-pkce-verifier');sessionStorage.removeItem('idirector-pkce-verifier');}catch(e){}
      history.replaceState(null,'',location.pathname);
      if(!verifier) return;
      fetch(SUPABASE_URL+'/auth/v1/token?grant_type=pkce',{method:'POST',headers:{'content-type':'application/json',apikey:PUBLISHABLE},body:JSON.stringify({auth_code:code,code_verifier:verifier})})
      .then(function(r){return r.json();}).then(function(d){
        if(!d||!d.access_token) throw new Error((d&&(d.error_description||d.msg))||'Google sign-in exchange failed');
        var dec=decodeSub(d.access_token); if(!dec||!dec.sub) throw new Error('invalid session');
        var um=(d.user&&d.user.user_metadata)||{};
        raw.set(SESSION_KEY,JSON.stringify({access_token:d.access_token,refresh_token:d.refresh_token||'',expires_at:d.expires_at||dec.exp,sub:dec.sub,email:(d.user&&d.user.email)||dec.email,name:um.full_name||um.name||um.display_name||dec.name||null,provider:'google'}));
        try{sessionStorage.setItem('idirector-workspace-endpoint-token',d.access_token);}catch(e){}
        location.reload();
      }).catch(function(e){try{sessionStorage.setItem('idirector-oauth-error',e.message);}catch(x){} location.reload();});
    } catch(e) {}
  })();
  // Migrate panel sessionStorage token into the shared session record.
  (function adoptPanelToken() {
    if (session()) return;
    try {
      var t = sessionStorage.getItem('idirector-workspace-endpoint-token');
      var d = t && decodeSub(t);
      if (d && d.sub && d.exp * 1000 > Date.now())
        raw.set(SESSION_KEY, JSON.stringify({ access_token: t, sub: d.sub, email: d.email, name: d.name || null, expires_at: d.exp }));
    } catch (e) {}
  })();
  var SCOPED = ['idirector-app-state-v1', 'idirector-chat-v1', 'idirector-memory-v1',
    'idirector-memory-ops-v1', 'idirector-feed-v1', 'idirector-claims-v1',
    'idirector-pending-plan-v1', 'idirector-tr-preview-v1', 'idirector-workspace-release',
    'idirector-finn-checkpoint', 'idirector-operator-receipts-v1', 'idirector-brain-receipts-v1',
    'idirector-brain-leg-receipts-v1', 'idirector-heartbeats-v1', 'idirector-presence-v1',
    'idirector-brain-v1', 'idirector-teammate-brains-v1', 'idirector-nvidia-v1',
    'idirector-metamuse-v1', 'idirector-deepseek-v1', 'idirector-daemon-token',
    'idirector-operator-backend-v1', 'idirector-agentfs-v1', 'idirector-archive',
    'idirector-blobs', 'idirector-export-v1', 'idirector-test-ladder-v1', 'idirector-devon-verdict'];
  function isScoped(key) {
    return SCOPED.some(function (b) { return key === b || key.indexOf(b + '-') === 0; });
  }
  function scopedKey(key) {
    return key + ':' + principalSub();
  }
  localStorage.getItem = function (key) {
    if (isScoped(key)) { var k = scopedKey(key); return k ? raw.get(k) : null; }
    return raw.get(key);
  };
  localStorage.setItem = function (key, value) {
    if (isScoped(key)) { var k = scopedKey(key); if (k) raw.set(k, value); return; }
    raw.set(key, value);
  };
  localStorage.removeItem = function (key) {
    if (isScoped(key)) { var k = scopedKey(key); if (k) raw.remove(k); return; }
    raw.remove(key);
  };
  function rawKeyList() { var out=[]; for (var k in localStorage) { if (Object.prototype.hasOwnProperty.call(localStorage,k) && typeof localStorage[k] === 'string') out.push(k); } return out; }
  function visibleKeys() {
    var sub = principalSub();
    return rawKeyList().filter(function (k) {
      var base = k.split(':')[0];
      if (!isScoped(base)) return true;
      return k === base + ':' + sub;
    });
  }
  try {
    Object.defineProperty(localStorage, 'length', { configurable: true, get: function () { return visibleKeys().length; } });
    localStorage.key = function (i) { var v = visibleKeys(); return i >= 0 && i < v.length ? v[i] : null; };
  } catch (e) {}
  function legacyPresent() {
    var all = rawKeyList();
    for (var i = 0; i < all.length; i++) { var kk = all[i];
      if (kk && isScoped(kk) && kk.indexOf(':') === -1 && EPHEMERAL.indexOf(kk) === -1 && !isEmptyShell(raw.get(kk))) return true; }
    return false;
  }
  function legacyKeys() {
    var keys = []; var all = rawKeyList();
    for (var i = 0; i < all.length; i++) { var kk = all[i];
      if (kk && isScoped(kk) && kk.indexOf(':') === -1 && !isEmptyShell(raw.get(kk))) keys.push(kk); }
    return keys;
  }
  function claimRecord() { try { return JSON.parse(raw.get(CLAIM_KEY) || '{}'); } catch (e) { return {}; } }
  function isEmptyShell(v) {
    if (v === null) return true;
    var s = String(v).trim();
    if (!s || s === 'null' || s === '{}' || s === '[]' || s === '""') return true;
    try { var o = JSON.parse(s);
      if (Array.isArray(o)) return o.length === 0;
      if (o && typeof o === 'object') return Object.keys(o).every(function (k) {
        var x = o[k]; return x === null || x === '' || x === 0 || x === false ||
          (Array.isArray(x) && x.length === 0) ||
          (x && typeof x === 'object' && Object.keys(x).length === 0); });
    } catch (e) {}
    return false;
  }
  function claimPlan(sub) {
    var plan = { importable: [], conflict: [], identical: [] };
    legacyKeys().forEach(function (b) {
      var v = raw.get(b), dest = raw.get(b + ':' + sub);
      if (dest === null || isEmptyShell(dest)) plan.importable.push(b);
      else if (dest === v) plan.identical.push(b);
      else plan.conflict.push(b);
    });
    return plan;
  }
  // In-page two-step confirm: native dialog is dismissed in some
  // browsers/sandboxes, which left the prompt stuck with no import.
  // test26 quota fix: byte preflight, identical-first + ascending-size
  // order, per-key isolation, ephemeral prune, and IndexedDB staging
  // move (stage+verify -> remove legacy -> write dest -> verify) so a
  // near-full localStorage never needs copy-then-delete headroom.
  var EPHEMERAL = ['idirector-heartbeats-v1', 'idirector-presence-v1'];
  function bytesOf(k, v) { return ((k ? k.length : 0) + (v ? String(v).length : 0)) * 2; }
  function claimInventory(sub) {
    var rows = legacyKeys().map(function (b) {
      var v = raw.get(b) || '', dest = raw.get(b + ':' + sub);
      return { key: b, bytes: bytesOf(b, v), kind: dest !== null && dest === v ? 'identical'
        : EPHEMERAL.indexOf(b) !== -1 ? 'prune'
        : (window.indexedDB && (v.length > 262144 || b.indexOf('checkpoint') !== -1)) ? 'vault'
        : (dest === null || isEmptyShell(dest)) ? 'import' : 'conflict' };
    });
    rows.sort(function (a, b2) {
      var rank = { identical: 0, prune: 1, vault: 2, import: 3, conflict: 4 };
      return rank[a.kind] - rank[b2.kind] || a.bytes - b2.bytes;
    });
    var total = 0; rawKeyList().forEach(function (kk) { total += bytesOf(kk, raw.get(kk)); });
    return { rows: rows, totalBytes: total,
      legacyBytes: rows.reduce(function (n, r) { return n + r.bytes; }, 0) };
  }
  function idbStage(op, key, value) {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) return reject(new Error('IndexedDB unavailable'));
      var req = indexedDB.open('idirector-claim-stage', 1);
      req.onupgradeneeded = function () { req.result.createObjectStore('stage'); };
      req.onerror = function () { reject(req.error || new Error('IndexedDB open failed')); };
      req.onsuccess = function () {
        var db = req.result;
        var tx = db.transaction('stage', op === 'get' ? 'readonly' : 'readwrite');
        var store = tx.objectStore('stage'); var r;
        if (op === 'put') r = store.put(value, key);
        else if (op === 'get') r = store.get(key);
        else r = store.delete(key);
        r.onsuccess = function () { db.close(); resolve(r.result); };
        r.onerror = function () { db.close(); reject(r.error || new Error('IndexedDB ' + op + ' failed')); };
      };
    });
  }
  // Move legacy value to destKey without copy-peak: stage in IDB,
  // verify staged copy, remove legacy (frees quota), write dest,
  // verify; on any failure restore legacy from staging. Never
  // overwrites a non-empty dest (caller picks quarantine key then).
  function stagedMove(b, destKey, sub) {
    var v = raw.get(b); if (v === null) return Promise.resolve('gone');
    var sk = sub + ':' + b;
    return idbStage('put', sk, v).then(function () { return idbStage('get', sk); })
      .then(function (staged) {
        if (staged !== v) throw new Error('staging verify failed for ' + b);
        var cur = session(); if (!cur || cur.sub !== sub) return idbStage('del', sk).then(function () { throw new Error('account changed; staging cleared, legacy untouched'); });
        raw.remove(b);
        try { raw.set(destKey, v); } catch (e) {
          try { raw.set(b, v); } catch (e2) { throw new Error('quota: ' + b + ' kept in staging — Retry claim resumes it'); }
          return idbStage('del', sk).then(function () { throw e; }, function () { throw e; });
        }
        if (raw.get(destKey) !== v) { try { raw.remove(destKey); raw.set(b, v); } catch (e) {} throw new Error('verify failed for ' + b); }
        return idbStage('del', sk).then(function () { return 'moved'; }, function () { return 'moved'; });
      });
  }
  function resumeStaged(sub) {
    if (!window.indexedDB) return Promise.resolve(0);
    return new Promise(function (resolve) {
      var req = indexedDB.open('idirector-claim-stage', 1);
      req.onupgradeneeded = function () { req.result.createObjectStore('stage'); };
      req.onerror = function () { resolve(0); };
      req.onsuccess = function () {
        var db = req.result; var r = db.transaction('stage', 'readonly').objectStore('stage').getAllKeys();
        r.onerror = function () { db.close(); resolve(0); };
        r.onsuccess = function () {
          var keys = (r.result || []).filter(function (k) { return String(k).indexOf(sub + ':') === 0; });
          db.close();
          var n = 0, ch = Promise.resolve();
          keys.forEach(function (sk) {
            var b = String(sk).slice(sub.length + 1);
            ch = ch.then(function () {
              var curS=session(); if(!curS||curS.sub!==sub) return; if (raw.get(b) !== null) return idbStage('del', sk); // legacy intact; staged is duplicate
              return idbStage('get', sk).then(function (v) {
                if (v == null) return;
                var destKey = b + ':' + sub;
                if (raw.get(destKey) !== null && !isEmptyShell(raw.get(destKey))) return; // keep staged, conflict
                raw.set(destKey, v);
                if (raw.get(destKey) === v) { n++; return idbStage('del', sk); }
              });
            }).catch(function () {});
          });
          ch.then(function () { resolve(n); });
        };
      };
    });
  }
  function claimLegacy() {
    var s = session(); if (!s || !s.sub) return;
    var inv = claimInventory(s.sub); var plan = claimPlan(s.sub);
    var bar = document.getElementById('idirector-account-bar');
    var slot = document.getElementById('ida-claim-confirm');
    if (!bar) return;
    if (slot) slot.remove();
    slot = document.createElement('span');
    slot.id = 'ida-claim-confirm'; slot.setAttribute('role', 'alertdialog');
    slot.setAttribute('aria-label', 'Confirm claiming earlier workspace');
    slot.setAttribute('style', 'display:inline-flex;flex-wrap:wrap;gap:8px;align-items:center;background:#1e293b;border:1px solid #f59e0b;border-radius:10px;padding:8px;max-width:100%;overflow-wrap:anywhere');
    var mb = function (n) { return (n / 1048576).toFixed(2) + ' MB'; };
    var eph = inv.rows.filter(function (r) { return r.kind === 'prune'; }); var cnt=function(k){return inv.rows.filter(function(r){return r.kind===k;}).length;};
    var largest = inv.rows.reduce(function (m, r) { return Math.max(m, r.bytes); }, 0);
    var fit = window.indexedDB ? 'Fit: largest area ' + mb(largest) + ' moves via staging, so no copy headroom is needed.'
      : 'Warning: staging (IndexedDB) unavailable in this browser; a near-full store may block large areas and retry will not help until space is freed.';
    slot.innerHTML = '<span>Claim ' + inv.rows.length + ' earlier stored area(s) (' + mb(inv.legacyBytes) + ' of ' + mb(inv.totalBytes) + ' stored on this browser, incl. any saved keys) into <strong>' + esc(displayName(s)) + '</strong>? Plan: ' + cnt('import') + ' import, ' + cnt('vault') + ' oversized vault to IndexedDB, ' + cnt('conflict') + ' conflict-quarantine (not overwritten), ' + cnt('identical') + ' identical, ' + cnt('prune') + ' ephemeral prune. ' + (eph.length ? eph.length + ' ephemeral heartbeat/presence area(s) (' + mb(eph.reduce(function(n,r){return n+r.bytes;},0)) + ') will be pruned, not imported (they regenerate). ' : '') + fit + ' Oversized/checkpoint areas are vaulted to IndexedDB (kept, restorable from the account bar, not loaded into localStorage). Only if it is yours.</span>' +
      '<button id="ida-claim-yes" style="min-height:45px;font-weight:700">Yes, claim it</button>' +
      '<button id="ida-claim-no" style="min-height:45px">Cancel</button>';
    bar.appendChild(slot);
    document.getElementById('ida-claim-no').onclick = function () { slot.remove(); var m=document.getElementById('ida-msg'); if(m)m.textContent='Claim cancelled — nothing moved.'; }; slot.onkeydown=function(e){if(e.key==='Escape')document.getElementById('ida-claim-no').click();};
    document.getElementById('ida-claim-yes').onclick = function () {
      var now = session(); if (!now || now.sub !== s.sub) { slot.innerHTML = '<span role="alert">Claim stopped: the signed-in account changed. Nothing was imported.</span>'; return; }
      var yes = document.getElementById('ida-claim-yes'); if (yes) { yes.disabled = true; yes.textContent = 'Claiming…'; }
      var noBtn = document.getElementById('ida-claim-no'); if (noBtn) { noBtn.disabled = true; noBtn.textContent = 'Claiming…'; }
      var imported = 0, quarantined = 0, identical = 0, pruned = 0, vaulted = 0, failed = [], stamp = Date.now();
      var rows = claimInventory(s.sub).rows;
      var sig = function (rs) { return rs.map(function (r) { return r.key + ':' + r.bytes + ':' + r.kind; }).join('|'); };
      if (sig(rows) !== sig(inv.rows)) { slot.innerHTML = '<span role="alert">Earlier areas changed since this plan was shown. Nothing moved — review the updated plan.</span>'; setTimeout(claimLegacy, 600); return; }
      var chain = resumeStaged(s.sub).then(function (n) { imported += n; }, function () {});
      rows.forEach(function (row) {
        chain = chain.then(function () {
          var cur = session(); if (!cur || cur.sub !== s.sub) throw new Error('account changed mid-claim');
          var b = row.key, v = raw.get(b); if (v === null) return;
          var destKey = b + ':' + s.sub, dest = raw.get(destKey);
          if (dest !== null && dest === v) { identical++; raw.remove(b); return; }
          if (EPHEMERAL.indexOf(b) !== -1) { pruned++; raw.remove(b); return; }
          var target = destKey, isQ = false;
          if (dest !== null && !isEmptyShell(dest)) {
            target = b + ':legacy-quarantine:' + s.sub + ':' + stamp;
            if (raw.get(target) !== null) target += ':' + Math.random().toString(36).slice(2, 8);
            isQ = true;
          } else if (dest !== null) raw.remove(destKey); // empty shell frees space
          var done = function () { if (isQ) quarantined++; else imported++; };
          if (window.indexedDB && (v.length > 262144 || b.indexOf('checkpoint') !== -1)) {
            var vk = 'vault:' + s.sub + ':' + b;
            return idbStage('put', vk, v).then(function(){return idbStage('get',vk);}).then(function(got){
              if(got!==v) throw new Error('vault verify failed for '+b);
              var cur2=session(); if(!cur2||cur2.sub!==s.sub) throw new Error('account changed; vault kept, legacy untouched');
              raw.remove(b); vaulted++;
            }).catch(function(e3){ failed.push(b+' ('+(e3&&e3.message||e3)+') — oversized area: retry, or Not mine to hide it; freeing browser storage also helps'); });
          }
          if (window.indexedDB && v.length > 131072) {
            return stagedMove(b, target, s.sub).then(done, function (e3) { failed.push(b + ' (' + (e3 && e3.message || e3) + ')'); });
          }
          try {
            raw.set(target, v);
            if (raw.get(target) !== v) throw new Error('verify failed for ' + b);
            raw.remove(b); done(); return;
          } catch (e) {
            try { raw.remove(target); } catch (e2) {}
            return stagedMove(b, target, s.sub).then(done, function (e3) {
              failed.push(b + ' (' + (e3 && e3.message || e3) + ')');
            });
          }
        }).catch(function (e) { failed.push(row.key + ' (' + (e && e.message || e) + ')'); });
      });
      chain.then(function () {
        try {
          var rec = claimRecord();
          rec.claims = rec.claims || {}; rec.claims[s.sub] = { email: s.email, imported: imported, vaulted: vaulted, quarantined: quarantined, identical: identical, pruned: pruned, failed: failed.length, at: new Date().toISOString() };
          rec.sub = s.sub; rec.email = s.email; rec.at = rec.claims[s.sub].at;
          raw.set(CLAIM_KEY, JSON.stringify(rec));
        } catch (e) { failed.push('claim record could not be saved (' + (e && e.message || e) + '); import outcome above still stands'); }
        if (failed.length) {
          ['ida-claim','ida-notmine'].forEach(function(id){var b=document.getElementById(id);if(b)b.remove();}); slot.innerHTML = '<span role="alert">Claim partly done: ' + imported + ' imported, ' + vaulted + ' oversized vaulted to IndexedDB (kept, not loaded into localStorage), ' + quarantined + ' quarantined, ' + identical + ' identical, ' + pruned + ' ephemeral pruned. Still blocked: ' + esc(failed.join('; ')) + '. Those earlier areas are untouched (or kept in staging) — retry, or hide with Not mine.</span>' +
            '<button id="ida-claim-retry" style="min-height:45px;font-weight:700">Retry claim</button>' +
            '<button id="ida-claim-close" style="min-height:45px">Close</button>';
          document.getElementById('ida-claim-retry').onclick = claimLegacy;
          document.getElementById('ida-claim-close').onclick = function () { slot.remove(); };
        } else {
          ['ida-claim','ida-notmine'].forEach(function(id){var b=document.getElementById(id);if(b)b.remove();}); slot.innerHTML = '<span role="status">Claimed: ' + imported + ' imported, ' + vaulted + ' oversized vaulted to IndexedDB (kept safely, frees localStorage), ' + quarantined + ' quarantined as conflicts (not overwritten), ' + identical + ' identical, ' + pruned + ' ephemeral pruned.</span>' +
            '<button id="ida-claim-reload" style="min-height:45px;font-weight:700">Reload to use imported workspace</button>';
          document.getElementById('ida-claim-reload').onclick = function () { location.reload(); }; setTimeout(function(){ location.reload(); }, 1500);
        }
      });
    };
    var no = document.getElementById('ida-claim-no'); if (no) no.focus();
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function auth(path, email, password, msg) {
    msg('Contacting Supabase Auth…');
    fetch(SUPABASE_URL + '/auth/v1/' + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', apikey: PUBLISHABLE },
      body: JSON.stringify({ email: email, password: password })
    }).then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (r) {
        if (r.d && r.d.access_token) {
          var d = decodeSub(r.d.access_token) || {};
          raw.set(SESSION_KEY, JSON.stringify({
            access_token: r.d.access_token, refresh_token: r.d.refresh_token || null,
            sub: (r.d.user && r.d.user.id) || d.sub, email: (r.d.user && r.d.user.email) || email,
            name: ((r.d.user && r.d.user.user_metadata) || {}).full_name || ((r.d.user && r.d.user.user_metadata) || {}).name || d.name || null,
            expires_at: d.exp
          }));
          try { sessionStorage.setItem('idirector-workspace-endpoint-token', r.d.access_token); } catch (e) {}
          location.reload();
        } else if (r.ok && r.d && r.d.user && Array.isArray(r.d.user.identities) && r.d.user.identities.length === 0)
          msg('That email is already registered or invited. Sign in, or choose Forgot password below to reset it. No new account was created.');
        else if (r.ok) msg('Account created. If email confirmation is required, confirm then sign in.');
        else msg('Auth stopped: ' + ((r.d && (r.d.msg || r.d.message || r.d.error_description)) || 'unknown error'));
      }).catch(function (e) { msg('Auth unreachable: ' + e.message); });
  }
  function displayName(s) {
    if (!s) return '';
    var n = s.name || (decodeSub(s.access_token || '') || {}).name || null;
    if (n && n.length > 40) n = n.slice(0, 40) + '…';
    if (n && s.email && n !== s.email) return n + ' (' + s.email + ')';
    return n || s.email || 'Signed in';
  }
  // Resolved claim/vault state: once this account claimed or declined,
  // say so in the bar instead of re-prompting or showing a dead vault
  // button. New legacy keys after a completed claim re-open the prompt
  // only when they were not part of the resolved record.
  function claimResolved(s) {
    var rec = claimRecord();
    if ((rec.declined || {})[s.sub] || rec.declinedBy === s.sub)
      return { state: 'declined', at: rec.at || null };
    var c = (rec.claims || {})[s.sub];
    if (c && !c.failed) return { state: 'claimed', at: c.at, counts: c };
    if (c && c.failed) return { state: 'partial', at: c.at, counts: c };
    return null;
  }
  function vaultKeys(sub, cb) {
    if (!window.indexedDB) return cb([]);
    try {
      var req = indexedDB.open('idirector-claim-stage', 1);
      req.onupgradeneeded = function () { req.result.createObjectStore('stage'); };
      req.onerror = function () { cb([]); };
      req.onsuccess = function () {
        var db = req.result;
        var r = db.transaction('stage', 'readonly').objectStore('stage').getAllKeys();
        r.onerror = function () { db.close(); cb([]); };
        r.onsuccess = function () {
          var keys = (r.result || []).filter(function (k) { return String(k).indexOf('vault:' + sub + ':') === 0; });
          db.close(); cb(keys);
        };
      };
    } catch (e) { cb([]); }
  }
  // Open access: signed-out is a full anonymous test workspace, never
  // a disabled shell. The order box, team dispatch and Testing Room
  // stay enabled; scope isolation above is what protects other data.
  function markOpenAccess() {
    if (document.body) {
      document.body.setAttribute('data-ida-open-access', session() ? 'signed-in' : 'anonymous');
      document.body.removeAttribute('data-ida-signed-out');
    }
  }
  function quarantineKeys(sub) {
    return rawKeyList().filter(function (k) { return k.indexOf(':legacy-quarantine:' + sub + ':') !== -1; });
  }
  function confirmBar(text, yesLabel, fn) {
    var bar = document.getElementById('idirector-account-bar'); if (!bar) return;
    var old = document.getElementById('ida-confirm'); if (old) old.remove();
    var slot = document.createElement('span');
    slot.id = 'ida-confirm'; slot.setAttribute('role', 'alertdialog');
    slot.setAttribute('style', 'display:inline-flex;flex-wrap:wrap;gap:8px;align-items:center;background:#1e293b;border:1px solid #f59e0b;border-radius:10px;padding:8px;max-width:100%;overflow-wrap:anywhere');
    slot.innerHTML = '<span>' + esc(text) + '</span>' +
      '<button id="ida-confirm-yes" style="min-height:45px;font-weight:700">' + esc(yesLabel) + '</button>' +
      '<button id="ida-confirm-no" style="min-height:45px">Cancel</button>';
    bar.appendChild(slot);
    document.getElementById('ida-confirm-no').onclick = function () { slot.remove(); };
    document.getElementById('ida-confirm-yes').onclick = function () { slot.remove(); fn(); };
    document.getElementById('ida-confirm-no').focus();
  }
  function mountBar() {
    if (document.getElementById('idirector-account-bar')) return;
    var s = session();
    var bar = document.createElement('div');
    bar.id = 'idirector-account-bar';
    bar.setAttribute('style', 'position:static;z-index:auto;display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:0;background:transparent;color:#e2e8f0;font:12px system-ui;border:0');
    if (s && s.sub) {
      var resolved = claimResolved(s);
      var showClaim = legacyPresent() && !(resolved && resolved.state === 'declined');
      var resolvedNote = '';
      if (!showClaim && resolved && resolved.state === 'claimed')
        resolvedNote = '<span id="ida-claim-resolved" style="color:#86efac">Earlier workspace claimed' + (quarantineKeys(s.sub).length ? ' — quarantine resolution pending below' : '') +
          (resolved.counts ? ' (' + (resolved.counts.imported || 0) + ' imported, ' + (resolved.counts.vaulted || 0) + ' vaulted, ' + (resolved.counts.quarantined || 0) + ' quarantined)' : '') + '.</span>';
      else if (!showClaim && resolved && resolved.state === 'declined')
        resolvedNote = '<span id="ida-claim-resolved" style="color:#94a3b8">Earlier workspace hidden for this account (Not mine).</span>';
      bar.innerHTML = '<strong>Account:</strong><span id="ida-email">' + esc(displayName(s)) + '</span>' +
        '<span style="color:#94a3b8">your workspace only</span>' + resolvedNote +
        (showClaim ? '<button id="ida-claim" style="min-height:45px">Claim earlier workspace on this browser</button><button id="ida-notmine" style="min-height:45px">Not mine — hide it</button>' : '') +
        '<button id="ida-vault" style="min-height:36px;display:none">Restore vaulted areas</button><button id="ida-vault-discard" style="min-height:36px;display:none">Discard vaulted</button>' +
        (quarantineKeys(s.sub).length ? '<button id="ida-quar-restore" style="min-height:36px">Restore quarantined (' + quarantineKeys(s.sub).length + ')</button><button id="ida-quar-discard" style="min-height:36px">Discard quarantined</button>' : '') +
        '<button id="ida-signout" style="min-height:36px">Sign out</button><span id="ida-msg" role="status"></span>';
      vaultKeys(s.sub, function (keys) {
        var vb0 = document.getElementById('ida-vault');
        if (!vb0) return;
        if (keys.length) { vb0.style.display = ''; vb0.textContent = 'Restore vaulted areas (' + keys.length + ')'; var vd2=document.getElementById('ida-vault-discard'); if(vd2) vd2.style.display=''; }
        else { vb0.remove(); var vd=document.getElementById('ida-vault-discard'); if(vd) vd.remove(); }
      });
    } else {
      bar.innerHTML = '<strong>Welcome</strong>' +
        '<button id="ida-signin-toggle" aria-expanded="false" style="min-height:36px;font-weight:700">Sign in</button>' +
        '<span id="ida-signin-panel" style="display:none;flex-wrap:wrap;gap:8px;align-items:center">' +
        '<button id="ida-google" style="min-height:45px;font-weight:700;background:#fff;color:#111;border-radius:999px;padding:0 16px">Continue with Google</button>' +
        '<span style="color:#94a3b8">or email</span><span style="color:#94a3b8">By continuing you agree to <a href="/terms.html" style="color:#7dd3fc">Terms</a> and <a href="/privacy.html" style="color:#7dd3fc">Privacy</a>.</span>' +
        
        '<input id="ida-email-in" type="email" placeholder="Email" aria-label="Email" style="min-height:36px">' +
        '<input id="ida-pass-in" type="password" placeholder="Password" aria-label="Password" style="min-height:36px">' +
        '<button id="ida-signin" style="min-height:36px">Sign in</button>' +
        '<button id="ida-signup" style="min-height:36px">Create account</button>' +
        '<button id="ida-forgot" style="min-height:45px">Forgot password</button>' +
        '<button id="ida-email-code" style="min-height:45px">Email me a sign-in code</button>' +
        '<span id="ida-code-slot" style="display:none;flex-wrap:wrap;gap:8px;align-items:center">' +
        '<input id="ida-code-in" type="text" autocomplete="one-time-code" placeholder="Code or paste email link" aria-label="Sign-in code" style="min-height:45px">' +
        '<button id="ida-code-verify" style="min-height:45px;font-weight:700">Sign in with code</button></span>' +
        '<span id="ida-recovery" style="display:none;flex-wrap:wrap;gap:8px;align-items:center">' +
        '<input id="ida-new-pass-in" type="password" placeholder="New password" aria-label="New password" autocomplete="new-password" style="min-height:45px">' +
        '<button id="ida-set-pass" style="min-height:45px;font-weight:700">Set new password</button></span></span>' +
        '<span id="ida-msg" role="status"></span>';
    }
    var slot = document.getElementById('sx-account-slot');
    if (slot) slot.appendChild(bar);
    else document.body.insertBefore(bar, document.body.firstChild);
    markOpenAccess();
    var msg = function (t) { var el = document.getElementById('ida-msg'); if (el) el.textContent = t; };
    var creds = function () {
      return { email: document.getElementById('ida-email-in').value.trim(), password: document.getElementById('ida-pass-in').value };
    };
    var tg = document.getElementById('ida-signin-toggle');
    if (tg) tg.onclick = function () { var pn = document.getElementById('ida-signin-panel'); var open = pn && pn.style.display !== 'none'; if (pn) pn.style.display = open ? 'none' : 'inline-flex'; tg.setAttribute('aria-expanded', open ? 'false' : 'true'); };
    var go = document.getElementById('ida-google'); if (go) go.onclick = googleOAuth;
    try { var oe = sessionStorage.getItem('idirector-oauth-error'); if (oe) { sessionStorage.removeItem('idirector-oauth-error'); msg('Google sign-in stopped: ' + oe + ' Email sign-in still works below.'); } } catch (e) {}
    var si = document.getElementById('ida-signin');
    if (si) si.onclick = function () { var c = creds(); if (!c.email || !c.password) return msg('Enter email and password first.'); auth('token?grant_type=password', c.email, c.password, msg); };
    var su = document.getElementById('ida-signup');
    if (su) su.onclick = function () { var c = creds(); if (!c.email || !c.password) return msg('Enter email and password first.'); auth('signup', c.email, c.password, msg); };
    var fg = document.getElementById('ida-forgot');
    if (fg) fg.onclick = function () { requestPasswordReset(document.getElementById('ida-email-in').value, msg); };
    var ec = document.getElementById('ida-email-code');
    if (ec) ec.onclick = function () { requestEmailCode(document.getElementById('ida-email-in').value, msg); };
    var cv = document.getElementById('ida-code-verify');
    if (cv) cv.onclick = function () { verifyEmailCode(document.getElementById('ida-email-in').value, document.getElementById('ida-code-in').value, msg); };
    try {
      var __recTok = sessionStorage.getItem('idirector-recovery-token');
      var __recErr = sessionStorage.getItem('idirector-recovery-error');
      if (__recErr) { sessionStorage.removeItem('idirector-recovery-error'); msg(__recErr); }
      if (__recTok) {
        var __recSlot = document.getElementById('ida-recovery');
        var __pn=document.getElementById('ida-signin-panel'); if(__pn) __pn.style.display='inline-flex'; if (__recSlot) __recSlot.style.display = 'inline-flex';
        msg('Reset link accepted. Enter a new password, then choose Set new password.');
        var __sp = document.getElementById('ida-set-pass');
        if (__sp) __sp.onclick = function () {
          updateRecoveredPassword(__recTok, document.getElementById('ida-new-pass-in').value, msg);
        };
      }
    } catch (e) {}
    var so = document.getElementById('ida-signout');
    if (so) so.onclick = function () {
      raw.remove(SESSION_KEY);
      try { sessionStorage.removeItem('idirector-workspace-endpoint-token'); } catch (e) {}
      location.reload();
    };
    var vb = document.getElementById('ida-vault');
    if (vb) vb.onclick = function () {
      var cur = session(); if (!cur || !cur.sub) return msg('Sign in first.');
      if (!window.indexedDB) return msg('IndexedDB unavailable; vault cannot be read here.');
      var req = indexedDB.open('idirector-claim-stage', 1);
      req.onupgradeneeded = function () { req.result.createObjectStore('stage'); };
      req.onerror = function () { msg('Vault open failed.'); };
      req.onsuccess = function () {
        var db = req.result; var r = db.transaction('stage','readonly').objectStore('stage').getAllKeys();
        r.onsuccess = function () {
          var keys = (r.result||[]).filter(function(k){return String(k).indexOf('vault:'+cur.sub+':')===0;}); db.close();
          if (!keys.length) return msg('No vaulted areas for this account.');
          var done=0, kept=[];
          var chain=Promise.resolve();
          keys.forEach(function(vk){ chain=chain.then(function(){
            var b=String(vk).slice(('vault:'+cur.sub+':').length);
            return idbStage('get',vk).then(function(v){
              var dest=b+':'+cur.sub;
              if (raw.get(dest)!==null && !isEmptyShell(raw.get(dest))) { kept.push(b+' (account copy exists)'); return; }
              try { raw.set(dest,v); } catch(e){ kept.push(b+' (still too large for localStorage; kept in vault)'); return; }
              if (raw.get(dest)!==v){ kept.push(b+' (verify failed; kept)'); return; }
              done++; return idbStage('del',vk);
            });
          }).catch(function(e){ kept.push(String(vk)+' ('+(e&&e.message||e)+')'); }); });
          chain.then(function(){ msg('Vault restore: '+done+' restored'+(kept.length?'; kept in vault: '+kept.join('; '):'')+(done?'. Reloading to use restored areas…':'.')); if(done) setTimeout(function(){location.reload();},1500); });
        };
      };
    };
    var qr = document.getElementById('ida-quar-restore');
    if (qr) qr.onclick = function () {
      var cur = session(); if (!cur) return;
      var names = quarantineKeys(cur.sub).map(function (k) { return k.split(':legacy-quarantine:')[0]; });
      confirmBar('Restore quarantined area(s) ' + names.join(', ') + ' over this account copies? Current copies are replaced.', 'Yes, restore', function () {
      var failed = [];
      quarantineKeys(cur.sub).forEach(function (k) { try {
        var base = k.split(':legacy-quarantine:')[0];
        raw.set(base + ':' + cur.sub, raw.get(k));
        if (raw.get(base + ':' + cur.sub) !== raw.get(k)) throw new Error('verify');
        raw.remove(k);
        } catch (e) { failed.push(k.split(':legacy-quarantine:')[0]); }
      });
      msg(failed.length ? 'Quarantine restore partly done; still quarantined: ' + failed.join(', ') : 'Quarantined areas restored. Reloading…');
      if (!failed.length) setTimeout(function () { location.reload(); }, 800);
      });
    };
    var qd = document.getElementById('ida-quar-discard');
    if (qd) qd.onclick = function () {
      var cur = session(); if (!cur) return;
      var names = quarantineKeys(cur.sub).map(function (k) { return k.split(':legacy-quarantine:')[0]; });
      confirmBar('Discard quarantined area(s) ' + names.join(', ') + ' permanently? This account copies stay.', 'Yes, discard', function () {
        quarantineKeys(cur.sub).forEach(function (k) { raw.remove(k); });
        msg('Quarantined areas discarded. Reloading…');
        setTimeout(function () { location.reload(); }, 800);
      });
    };
    var vdis = document.getElementById('ida-vault-discard');
    if (vdis) vdis.onclick = function () {
      var cur = session(); if (!cur) return;
      vaultKeys(cur.sub, function (keys) {
        var names = keys.map(function (k) { return String(k).slice(('vault:' + cur.sub + ':').length); });
        confirmBar('Discard vaulted area(s) ' + names.join(', ') + ' permanently? These may be the only copies.', 'Yes, discard', function () {
        var chain = Promise.resolve();
        keys.forEach(function (k) { chain = chain.then(function () { return idbStage('del', k); }); });
        chain.then(function () { msg('Vaulted areas discarded. Reloading…'); setTimeout(function () { location.reload(); }, 800); });
        });
      });
    };
    var cl = document.getElementById('ida-claim');
    if (cl) cl.onclick = claimLegacy;
    var nm = document.getElementById('ida-notmine');
    if (nm) nm.onclick = function () { var prev = {}; try { prev = JSON.parse(raw.get(CLAIM_KEY) || '{}'); } catch (e) {} prev.declined = prev.declined || {}; prev.declined[(session() || {}).sub || ''] = true; prev.declinedBy = (session() || {}).sub || null; prev.at = new Date().toISOString(); raw.set(CLAIM_KEY, JSON.stringify(prev)); location.reload(); };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountBar);
  else mountBar();
  window.addEventListener('storage', function (e) {
    if (e.key === SESSION_KEY) location.reload();
  });
  var hadSession = !!session();
  setInterval(function () {
    var now = !!session();
    if (hadSession && !now) location.reload();
    hadSession = now;
  }, 30000);
  window.IDirectorAuth = { session: session, scopedKey: scopedKey, displayName: displayName, anonId: anonId, principalSub: principalSub, openAccess: true };
})();
